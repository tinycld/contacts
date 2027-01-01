import { reject, rpc } from 'ferrobase:server'
import { packageAccessOf, requirePackageWrite } from '@tinycld/core/server/pkgaccess'
import { z } from 'zod'
import { defaultBookOf, findDefaultBook } from './books'

const openBookArgs = z.null()

// The book for the contacts screen and for a new contact. It is null only for a user with read-only access who has none
export const openBook = rpc.define('contacts.openBook', async (args: null, ctx) => {
    if (!openBookArgs.safeParse(args).success) {
        throw reject('bad_arguments', 'Your address book cannot be opened.')
    }
    if ((await packageAccessOf(ctx.db, ctx.user, 'contacts')) === 'readonly') {
        return { id: await findDefaultBook(ctx.db, ctx.user.id) }
    }
    await requirePackageWrite({ db: ctx.db, reject }, ctx.user, 'contacts')
    // No client writes `default_for`, so the rules of the caller refuse this write. The check above protects it, and the
    // book is always one of the caller
    return { id: await defaultBookOf(ctx.admin.db, ctx.user.id) }
})
