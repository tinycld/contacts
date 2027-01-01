import { Avatar } from '@tinycld/core/client/components/Avatar'

/** The color comes from the id, so it stays when the name changes. */
export function ContactAvatar({ id, name, email }: { id: string; name: string; email: string }) {
    return <Avatar user={{ id, name, email }} size={36} />
}
