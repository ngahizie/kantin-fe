import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import { AxiosError } from 'axios'
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  isHandledIdleSessionError,
  queryClient,
  setQueryErrorHandler,
} from '@/lib/query-client'
import { ThemeProvider } from './context/theme-provider'
// Generated Routes
import { routeTree } from './routeTree.gen'
// Styles
import './styles/index.css'

// Create a new router instance
const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 30_000,
})

setQueryErrorHandler((error) => {
  if (isHandledIdleSessionError(error)) return
  if (error instanceof AxiosError) {
    if (error.response?.status === 401) {
      toast.error('Session expired!')
      useAuthStore.getState().auth.reset()
      const redirect = `${router.history.location.href}`
      router.navigate({ to: '/sign-in', search: { redirect } })
    }
    if (error.response?.status === 500) {
      toast.error('Internal Server Error!')
      // Only navigate to error page in production to avoid disrupting HMR in development
      if (import.meta.env.PROD) {
        router.navigate({ to: '/500' })
      }
    }
    if (error.response?.status === 403) {
      // router.navigate("/forbidden", { replace: true });
    }
  }
})

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Render the app
const rootElement = document.getElementById('root')!
if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement)
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </QueryClientProvider>
    </StrictMode>
  )
}
