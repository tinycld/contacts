import { cron, hooks, jobs } from 'ferrobase:server'
import { bindLabels } from '@tinycld/core/server/labels'
import './access'
import './address-lookup'
import './automation'
import './books'
import './carddav'
import './names'
import './rpc'
// After each other `beforeCommit` hook that writes a record
import './audit'

// The label assignments of a contact that is deleted go away. A contact in Deleted keeps them
bindLabels({ cron, hooks, jobs }, 'contacts/contacts')
