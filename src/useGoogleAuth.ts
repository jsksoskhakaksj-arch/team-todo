import { useEffect, useRef, useState } from 'react'
import { loadGoogleScript } from './useAuth'

export function useGoogleAuth(
  configured: boolean,
  clientId: string,
  onCredential: (credential: string) => void,
) {
  const googleBtnRef = useRef<HTMLDivElement>(null)
  const onCredentialRef = useRef(onCredential)
  onCredentialRef.current = onCredential
  const [googleErr, setGoogleErr] = useState('')
  useEffect(() => {
    if (!configured || !clientId || !googleBtnRef.current) return
    let cancelled = false
    setGoogleErr('')
    loadGoogleScript()
      .then(() => {
        if (cancelled || !googleBtnRef.current) return
        try {
          window.google?.accounts?.id?.initialize({
            client_id: clientId,
            callback: (resp: any) => {
              if (resp?.credential) onCredentialRef.current(resp.credential)
            },
            auto_select: false,
          })
          if (googleBtnRef.current) googleBtnRef.current.innerHTML = ''
          window.google?.accounts?.id?.renderButton(googleBtnRef.current, {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            locale: 'th',
          })
        } catch (e: any) {
          setGoogleErr(e?.message || 'โหลดปุ่ม Google ไม่สำเร็จ')
        }
      })
      .catch(() => {
        if (!cancelled) setGoogleErr('โหลด Google ไม่สำเร็จ')
      })
    return () => {
      cancelled = true
    }
  }, [configured, clientId])
  return { googleBtnRef, googleErr }
}
