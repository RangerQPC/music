import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useUi } from '../store/ui'

export function Toast() {
  const toast = useUi((state) => state.toast)
  const clearToast = useUi((state) => state.clearToast)
  if (!toast) return null
  const Icon = toast.tone === 'error' ? AlertCircle : toast.tone === 'success' ? CheckCircle2 : Info
  return (
    <div className={`toast toast-${toast.tone}`} role="status">
      <Icon size={17} />
      <span>{toast.message}</span>
      <button type="button" onClick={clearToast} aria-label="关闭提示">
        <X size={14} />
      </button>
    </div>
  )
}
