import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(cleanup)

// O jsdom não mede telas: os testes de componente veem a versão de computador.
window.scrollTo = () => {}
window.matchMedia = (query) =>
  Object.assign(new EventTarget(), { matches: true, media: query }) as MediaQueryList
