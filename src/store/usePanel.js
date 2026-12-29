import { create } from 'zustand'

// Which details are open: the name of a part of the portfolio, and the entry in it to start at.
export const usePanel = create(() => ({ open: null, item: 0 }))

export const openPanel = (open, item = 0) => usePanel.setState({ open, item })
export const closePanel = () => usePanel.setState({ open: null })
