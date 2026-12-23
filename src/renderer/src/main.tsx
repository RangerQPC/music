import { createRoot } from 'react-dom/client'
import App from './App'
import { setProxyBase } from './lib/proxy'
import './styles.css'

async function bootstrap() {
  const container = document.getElementById('root')!
  try {
    const runtime = await window.music.getRuntime()
    setProxyBase(runtime.proxyBase)
    createRoot(container).render(<App />)
  } catch (error) {
    console.error(error)
    container.innerHTML = `
      <div style="padding:60px;color:#f2f2f5;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif;">
        <h2>声影启动失败</h2>
        <pre style="white-space:pre-wrap;color:#ff8c8c;">${String(error)}</pre>
      </div>`
  }
}

void bootstrap()
