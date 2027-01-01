import { useThemeColor } from '@tinycld/core/client/lib/use-app-theme'
import { Button } from '@tinycld/core/client/ui/button'
import { ArrowLeft } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'

interface PageHeaderProps {
    onBack: () => void
    /** What is beside the back button. */
    title?: ReactNode
    /** The actions of the page. */
    children?: ReactNode
}

export function PageHeader({ onBack, title, children }: PageHeaderProps) {
    const color = useThemeColor('foreground')
    return (
        <View className="mb-5 flex-row flex-wrap items-center justify-between gap-2">
            <View className="min-w-0 flex-row items-center gap-2">
                <Button variant="ghost" size="icon" accessibilityLabel="Back" onPress={onBack}>
                    <ArrowLeft size={24} color={color} />
                </Button>
                {title}
            </View>
            <View className="flex-row items-center gap-2">{children}</View>
        </View>
    )
}
