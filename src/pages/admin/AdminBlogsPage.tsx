import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import BlogsTable from '@/components/admin/BlogsTable'
import { useNavigate } from '../../navigation/RouterContext'
import { PATHS } from '../../navigation/paths'

export function AdminBlogsPage() {
  const navigate = useNavigate()

  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-serif text-3xl font-normal tracking-tight text-foreground">
            Blogs
          </h1>
          <p className="mt-2 text-xs text-muted-foreground">
            Manage archived blogs, editorial review drafts, and subscriber access tiers.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => navigate(PATHS.ADMIN_BLOG_CREATE)}
          className="self-start px-4 py-2 text-xs font-medium shadow-2xs sm:self-auto"
        >
          <Plus aria-hidden="true" className="size-3.5" />
          <span>Create New Blog</span>
        </Button>
      </div>

      <BlogsTable />
    </div>
  )
}