import { Button } from './Button'
import { Message } from './Message'

type Props = { error: Error; onRetry: () => void }

export function LoadError({ error, onRetry }: Props) {
  return (
    <div className="space-y-4">
      <Message tone="danger">{error.message}</Message>
      <Button variant="secondary" onClick={onRetry}>
        Tentar de novo
      </Button>
    </div>
  )
}
