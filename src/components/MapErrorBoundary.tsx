import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
}

export default class MapErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: unknown) {
    console.error('Map failed to load:', error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="absolute inset-0 flex items-center justify-center bg-neutral-100 p-6 text-center text-sm text-neutral-600">
          The map failed to load — your browser may not support WebGL2. Try a different or updated browser.
        </div>
      )
    }
    return this.props.children
  }
}
