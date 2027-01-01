import { Avatar } from '@tinycld/core/client/components/Avatar'

/** The color comes from the id, so it stays when the name changes. */
export function ContactAvatar({
    id,
    name,
    email,
    size = 36,
}: {
    id: string
    name: string
    email: string
    size?: number
}) {
    return <Avatar user={{ id, name, email }} size={size} />
}
