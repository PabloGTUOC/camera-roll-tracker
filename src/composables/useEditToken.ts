import { ref } from 'vue'

const STORAGE_KEY = 'crt-edit-token'

const readStoredToken = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

const writeStoredToken = (token: string) => {
  try {
    if (token) {
      localStorage.setItem(STORAGE_KEY, token)
    } else {
      localStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export function useEditToken(apiBase = '/api') {
  const editToken = ref(readStoredToken())
  const canEdit = ref(false)
  const tokenError = ref('')
  const isCheckingToken = ref(false)

  const invalidateToken = () => {
    writeStoredToken('')
    editToken.value = ''
    canEdit.value = false
  }

  const verifyStoredToken = async (onRateLimit?: (message: string) => void) => {
    if (!editToken.value) {
      canEdit.value = false
      return
    }
    isCheckingToken.value = true
    try {
      const res = await fetch(`${apiBase}/auth/check`, {
        headers: { 'X-Edit-Token': editToken.value },
      })
      if (res.ok) {
        canEdit.value = true
        tokenError.value = ''
      } else if (res.status === 401) {
        invalidateToken()
      } else if (res.status === 429) {
        canEdit.value = false
        const data = await res.json().catch(() => ({}))
        const message = data.error ?? 'Too many attempts, try again later'
        tokenError.value = message
        onRateLimit?.(message)
      } else {
        canEdit.value = false
      }
    } catch {
      canEdit.value = false
    } finally {
      isCheckingToken.value = false
    }
  }

  const unlockWithToken = async (inputToken: string) => {
    if (!inputToken) return false
    isCheckingToken.value = true
    tokenError.value = ''
    try {
      const res = await fetch(`${apiBase}/auth/check`, {
        headers: { 'X-Edit-Token': inputToken },
      })
      if (res.ok) {
        writeStoredToken(inputToken)
        editToken.value = inputToken
        canEdit.value = true
        tokenError.value = ''
        return true
      }
      if (res.status === 401) {
        canEdit.value = false
        tokenError.value = 'Wrong token'
        return false
      }
      const data = await res.json().catch(() => ({}))
      canEdit.value = false
      tokenError.value = data.error ?? `Request failed: ${res.status}`
      return false
    } catch (err) {
      canEdit.value = false
      tokenError.value = (err as Error).message
      return false
    } finally {
      isCheckingToken.value = false
    }
  }

  const lockEditing = () => {
    invalidateToken()
    tokenError.value = ''
  }

  return {
    editToken,
    canEdit,
    tokenError,
    isCheckingToken,
    verifyStoredToken,
    unlockWithToken,
    lockEditing,
    invalidateToken,
  }
}
