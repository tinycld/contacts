// Package contacts is the contacts feature's PocketBase server extension. It is
// linked into the app-shell binary by the generator (from the manifest's
// `server: { package, module }` field) and its Register(app) is called once at
// boot.
//
// It wires the contacts feature's server-side Go by driving core's reusable
// capability libraries with a contacts-shaped config, and adds the small pieces
// that are genuinely contacts-specific (the vcard_uid autogen hook and a
// $contacts JS binding). The heavy, generic Go — the CardDAV protocol server +
// vCard codec, the FTS5 index sync + query, and the federated search endpoint —
// lives once in core (tinycld.org/core/{carddav,fts,search}); this package
// contributes the field maps, a search source, its OAuth scopes, an
// address-book lookup, and the two vCard file routes.
//
// Extension points for package authors / customizers (no fork needed):
//   - TS record hooks: drop a *.pb.ts into pb-hooks/ and bind onRecordCreate/
//     Update/Delete('contacts'); it runs alongside this Go on the sobek jsvm.
//   - core/fts binds the standard PocketBase record events
//     (OnRecordAfter{Create,Update,Delete}Success('contacts')) for index sync; a
//     TS hook can bind those same events.
//   - The $contacts.* JS binding (bindings.go) exposes Go-backed search to TS.
package contacts

import (
	"strings"

	"ganigeorgiev.com/pocketbase/pocketbase"
	"ganigeorgiev.com/pocketbase/pocketbase/core"
	"github.com/google/uuid"

	"tinycld.org/core/audit"
	"tinycld.org/core/carddav"
	"tinycld.org/core/fts"
	"tinycld.org/core/oauth"
	"tinycld.org/core/search"
)

// ftsConfig is the contacts FTS index/search config, shared by the index-sync
// hooks, the federated search source (search_source.go) and the
// $contacts.search binding (bindings.go). The fts_contacts virtual table is
// created by the package's pb-migration; this only reads/writes it.
var ftsConfig = fts.Config{
	Slug:       "contacts",
	Collection: "contacts",
	Table:      "fts_contacts",
	Columns: []fts.Column{
		{FTS: "first_name", Field: "first_name"},
		{FTS: "last_name", Field: "last_name"},
		{FTS: "email", Field: "email"},
		{FTS: "company", Field: "company"},
		{FTS: "phone", Field: "phone"},
		{FTS: "notes", Field: "notes", Strip: true},
	},
	Scope: fts.OwnerScope{Field: "owner"},
	Output: []fts.OutputColumn{
		{Name: "first_name"},
		{Name: "last_name"},
		{Name: "email"},
		{Name: "company"},
		{Name: "phone"},
		{Name: "favorite", Type: "bool"},
		{Name: "deleted_at"},
	},
	SoftDeleteField: "deleted_at",
}

// cardDAVSource maps the contacts collection to a vCard address book. Single-org:
// owner holds a users id directly, so the book is the caller's own contacts.
var cardDAVSource = carddav.Source{
	Slug: "contacts",
	// Under the reserved /dav namespace, like every DAV mount. /contacts is
	// where the tree mounted before; it stays a full alias so a client set up
	// against it keeps syncing (and it is the path the in-app help gave).
	Prefix:          "/dav/contacts",
	Aliases:         []string{"/contacts"},
	Collection:      "contacts",
	ListFilter:      "owner = {:ownerId} && deleted_at = ''",
	Sort:            "-updated",
	OwnerField:      "owner",
	UIDField:        "vcard_uid",
	SoftDeleteField: "deleted_at",
	VCard: carddav.VCardMap{
		Version: "4.0",
		Name:    carddav.NameMap{Given: "first_name", Family: "last_name"},
		Simple: map[string]string{
			"EMAIL": "email",
			"TEL":   "phone",
			"ORG":   "company",
			"TITLE": "job_title",
			"NOTE":  "notes",
		},
		RevField: "updated",
		// CardDAV addresses objects by URL path and so never needed UID in the
		// card body. A vCard FILE has no path, so the export endpoint's cards
		// carry no identity without this and re-importing one's own export
		// duplicates every contact instead of matching it.
		UIDField: "vcard_uid",
	},
}

// Register composes the contacts server — the package's single entry point,
// called by the generator's package_extensions.go. A build links exactly the
// installed features, so the build is the gate and the CardDAV mount needs no
// condition of its own (a package whose server must differ by deployment
// detects it via coreserver.GetEmbeddedContext — contacts has no such
// difference).
func Register(app *pocketbase.PocketBase) {
	registerShared(app)
	// See calendar: a rejected prefix leaves CardDAV unmounted rather than
	// taking the process down.
	if err := carddav.Register(app, []carddav.Source{cardDAVSource}); err != nil {
		app.Logger().Error("contacts: CardDAV registration failed", "error", err)
	}

	// vCard file export/import for the CLI. CardDAV cannot serve it: it is
	// Basic-Auth only and mounted outside the API router, while the CLI carries
	// an OAuth bearer token. Both share cardDAVSource's field map.
	app.OnServe().BindFunc(func(e *core.ServeEvent) error {
		bindVCardEndpoints(app, e)
		return e.Next()
	})
}

// registerShared is kept as the non-mount bulk of the composition.
func registerShared(app *pocketbase.PocketBase) {
	// What an OAuth token may reach in this package. Core knows nothing about
	// it until this runs; see oauth.Package for the shape.
	oauth.RegisterPackage(oauthPackage())

	// Audit logging via core's reusable helper. Single-org: audit rows carry no
	// org, so only the display label (first + last name) is customized.
	audit.RegisterCollection(app, "contacts", &audit.CollectionConfig{
		ExtractLabel: func(record *core.Record) string {
			first := record.GetString("first_name")
			last := record.GetString("last_name")
			return strings.TrimSpace(first + " " + last)
		},
	})

	// FTS index-sync record hooks only — deliberately NOT fts.Register, which
	// would also mount GET /api/contacts/search. Both the palette and the
	// contacts screen's own search box now read the federated /api/search
	// (the screen scopes it with pkg=contacts), so a per-package route would
	// have no reader.
	fts.RegisterSync(app, ftsConfig)

	// Contacts' contribution to the federated GET /api/search.
	search.RegisterSources(searchSource())

	bindVCardUIDHook(app)

	registerAddressBook()

	// $contacts.* JS binding for TS hooks that need Go-backed contacts logic.
	registerJSVMBinding(app)
}

// bindVCardUIDHook auto-generates a stable vcard_uid for any contact created
// without one (the CLI's add, seed data, other REST clients) so CardDAV clients
// get a consistent object path. The app's create form sets its own
// urn:uuid: UID, so the hook does not fire for it. (core/carddav also backfills a UID on read
// for older rows; this covers the create path.)
//
// It is a named function so the vCard endpoint tests can bind the real hook
// instead of stamping UIDs by hand — the UID is the identity file import
// matches on, so a fixture that faked it would hide a regression here.
func bindVCardUIDHook(app core.App) {
	app.OnRecordCreate("contacts").BindFunc(func(e *core.RecordEvent) error {
		if e.Record.GetString("vcard_uid") == "" {
			e.Record.Set("vcard_uid", "urn:uuid:"+uuid.NewString())
		}
		return e.Next()
	})
}
