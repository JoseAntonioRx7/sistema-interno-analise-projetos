import { ActivityList } from '@/features/activity/ActivityList'

import { useProjectActivity } from './api'
import { useProjectContext } from './ProjectPage'

export function ProjectHistory() {
  const { project } = useProjectContext()
  return (
    <div className="max-w-2xl">
      <ActivityList activity={useProjectActivity(project.id)} />
    </div>
  )
}
