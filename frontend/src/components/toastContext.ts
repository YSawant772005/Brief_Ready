import { createContext, useContext } from 'react'

export interface ToastAction {
  label: string
  run: () => void
}

export type Announce = (message: string, action?: ToastAction) => void
export type Copy = (label: string, getText: () => Promise<string>) => void

export const ToastContext = createContext<{ announce: Announce; copy: Copy }>({
  announce: () => {},
  copy: () => {},
})

export const useAnnounce = () => useContext(ToastContext).announce
export const useCopy = () => useContext(ToastContext).copy
