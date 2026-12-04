import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

type PageHeaderToolbarContextValue = {
  titleLeading: ReactNode | null
  setTitleLeading: (node: ReactNode | null) => void
  titleAddon: ReactNode | null
  setTitleAddon: (node: ReactNode | null) => void
  actionsToolbar: ReactNode | null
  setActionsToolbar: (node: ReactNode | null) => void
}

const PageHeaderToolbarContext =
  createContext<PageHeaderToolbarContextValue | null>(null)

export function PageHeaderToolbarProvider({ children }: { children: ReactNode }) {
  const [titleLeading, setTitleLeading] = useState<ReactNode | null>(null)
  const [titleAddon, setTitleAddon] = useState<ReactNode | null>(null)
  const [actionsToolbar, setActionsToolbar] = useState<ReactNode | null>(null)
  const value = useMemo(
    () => ({
      titleLeading,
      setTitleLeading,
      titleAddon,
      setTitleAddon,
      actionsToolbar,
      setActionsToolbar,
    }),
    [titleAddon, actionsToolbar, titleLeading],
  )
  return (
    <PageHeaderToolbarContext.Provider value={value}>
      {children}
    </PageHeaderToolbarContext.Provider>
  )
}

/** Content before the page title (e.g. back link). */
export function PageHeaderTitleLeadingSlot() {
  const ctx = useContext(PageHeaderToolbarContext)
  if (!ctx?.titleLeading) return null
  return <div className="page-header-title-leading">{ctx.titleLeading}</div>
}

/** Extra content beside the page title (e.g. count badge). */
export function PageHeaderTitleAddonSlot() {
  const ctx = useContext(PageHeaderToolbarContext)
  if (!ctx?.titleAddon) return null
  return <span className="page-header-title-addon">{ctx.titleAddon}</span>
}

/** Page tools in the header actions row (before notifications). */
export function PageHeaderActionsToolbarSlot() {
  const ctx = useContext(PageHeaderToolbarContext)
  if (!ctx?.actionsToolbar) return null
  return (
    <div className="page-header-actions-toolbar">{ctx.actionsToolbar}</div>
  )
}

export function usePageHeaderTitleAddon(addon: ReactNode | null) {
  const setTitleAddon = useContext(PageHeaderToolbarContext)?.setTitleAddon
  useEffect(() => {
    if (!setTitleAddon) return
    setTitleAddon(addon)
    return () => setTitleAddon(null)
  }, [addon, setTitleAddon])
}

export function usePageHeaderTitleLeading(leading: ReactNode | null) {
  const setTitleLeading = useContext(PageHeaderToolbarContext)?.setTitleLeading
  useEffect(() => {
    if (!setTitleLeading) return
    setTitleLeading(leading)
    return () => setTitleLeading(null)
  }, [leading, setTitleLeading])
}

export function usePageHeaderActionsToolbar(toolbar: ReactNode | null) {
  const setActionsToolbar = useContext(PageHeaderToolbarContext)?.setActionsToolbar
  useEffect(() => {
    if (!setActionsToolbar) return
    setActionsToolbar(toolbar)
    return () => setActionsToolbar(null)
  }, [setActionsToolbar, toolbar])
}
