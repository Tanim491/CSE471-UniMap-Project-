// Format a number as money, e.g. formatMoney(16786, 'EUR') -> "€16,786"
// digits = decimals to show (0 for totals, 2 for wages like €13.50)
export function formatMoney(amount, currency, digits = 0) {
  if (amount === null || amount === undefined) return '—'
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount)
  } catch {
    // unknown currency code: show the number with the code after it
    return `${Math.round(amount).toLocaleString('en-US')} ${currency}`
  }
}

// Read the error message FastAPI sends back ({"detail": "..."}).
// For 422 validation errors detail is a list, so show the first message.
export function apiError(err, fallback) {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length) return detail[0].msg
  return fallback
}
