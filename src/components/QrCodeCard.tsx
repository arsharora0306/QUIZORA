import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Download } from 'lucide-react'

interface QrCodeCardProps {
  value: string
  label: string
  filename?: string
}

export function QrCodeCard({
  value,
  label,
  filename = 'quizora-join-qr.svg',
}: QrCodeCardProps) {
  const [svgMarkup, setSvgMarkup] = useState<string>('')
  const [qrError, setQrError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    QRCode.toString(value, {
      type: 'svg',
      margin: 2,
      width: 176,
      color: {
        dark: '#0B0B0C',
        light: '#F5F4F1',
      },
    })
      .then((svg) => {
        if (active) {
          setSvgMarkup(svg)
          setQrError(null)
        }
      })
      .catch((err) => {
        if (active) {
          setQrError(
            err instanceof Error ? err.message : 'Unable to generate QR code.',
          )
        }
      })

    return () => {
      active = false
    }
  }, [value])

  const handleDownloadSvg = () => {
    if (!svgMarkup) return
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  return (
    <div className="inline-flex flex-col items-center gap-3 rounded-xl border border-slate-blue bg-midnight-navy p-4 text-center">
      {qrError ? (
        <p className="text-xs text-coral">{qrError}</p>
      ) : svgMarkup ? (
        <div
          aria-label={`QR code for ${label}`}
          className="overflow-hidden rounded-lg border border-slate-blue bg-warm-white p-2"
          dangerouslySetInnerHTML={{ __html: svgMarkup }}
        />
      ) : (
        <div className="h-[176px] w-[176px] animate-pulse rounded-lg bg-deep-blue" />
      )}
      <p className="max-w-[200px] truncate font-mono text-[11px] text-steel-blue">
        {label}
      </p>
      {svgMarkup && (
        <button
          type="button"
          onClick={handleDownloadSvg}
          className="inline-flex items-center gap-1.5 rounded-md border border-slate-blue bg-deep-blue px-3 py-1.5 text-xs font-semibold text-warm-white hover:border-coral"
        >
          <Download className="h-3.5 w-3.5" />
          <span>Download QR (SVG)</span>
        </button>
      )}
    </div>
  )
}
