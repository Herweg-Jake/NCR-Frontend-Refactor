import * as React from "react"
import { HoverCard, HoverCardTrigger, HoverCardContent } from "@/components/ui/hover-card"
import { Button } from "@/components/ui/button"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import clsx from "clsx"

export type UserProfileData = {
  username?: string | null
  name?: string | null
  email?: string | null
  imageUrl?: string | null
}

export type UserProfileProps = {
  user?: UserProfileData | null
  onLogout: () => void
  onOpenSettings?: () => void
  className?: string
}

export default function UserProfile({ user, onLogout, onOpenSettings, className }: UserProfileProps) {
  const initial = (user?.username?.[0] ?? user?.name?.[0] ?? "U").toUpperCase()
  const displayName = user?.name || user?.username || "User"
  const email = user?.email || "user@unr.edu"

  return (
    <div className={clsx("pt-4", className)}>
      <HoverCard openDelay={80} closeDelay={120}>
        <HoverCardTrigger asChild>
          <button
            type="button"
            className="w-full text-left"
            aria-label="User profile and account actions"
          >
            <div className="flex items-center rounded-md p-2 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Avatar className="w-8 h-8 mr-2">
                {user?.imageUrl ? (
                  <AvatarImage src={user.imageUrl} alt={displayName ?? "User"} />
                ) : null}
                <AvatarFallback className="bg-unr-blue text-white font-bold">
                  {initial}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="font-medium truncate">{displayName}</p>
                <p className="text-xs text-muted-foreground truncate">{email}</p>
              </div>
            </div>
          </button>
        </HoverCardTrigger>

        <HoverCardContent
          side="top"
          align="center"
          className="w-72 z-[999]" 
        >
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1"
              onClick={onOpenSettings}
              disabled={!onOpenSettings}
            >
              Account Settings
            </Button>
            <Button
              variant="destructive"
              size="sm"
              className="flex-1"
              onClick={onLogout}
            >
              Log out
            </Button>
          </div>
        </HoverCardContent>
      </HoverCard>
    </div>
  )
}
