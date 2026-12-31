export function formatMoney(amount: number, symbol: string, currency: string): string {
  const rounded = Math.round(amount)
  if (currency === 'INR') {
    const abs = Math.abs(rounded).toString()
    const formatted =
      abs.length > 3
        ? `${abs.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')},${abs.slice(-3)}`
        : abs
    return `${rounded < 0 ? '-' : ''}${symbol}${formatted}`
  }
  return `${rounded < 0 ? '-' : ''}${symbol}${Math.abs(rounded).toLocaleString('en-US')}`
}
