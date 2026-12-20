import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download } from 'lucide-react';
import { BacktoBaseLoader } from './BacktoBaseLoader';

interface QRCodeViewProps {
  value: string;
  size?: number;
  downloadName?: string;
  className?: string;
}

export const QRCodeView: React.FC<QRCodeViewProps> = ({
  value,
  size = 180,
  downloadName,
  className = '',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, {
      width: size * 2,
      margin: 4,
      color: {
        dark: '#111215',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  const handleDownload = () => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${downloadName || value}.png`;
    a.click();
  };

  return (
    <div className={`inline-flex max-w-full flex-col items-center gap-3 ${className}`}>
      <div
        className="max-w-full aspect-square rounded-2xl border border-border-subtle bg-white p-3 shadow-card"
        style={{ width: size + 24 }}
      >
        {dataUrl ? (
          <img
            src={dataUrl}
            alt="Admission QR code"
            width={size}
            height={size}
            className="h-full w-full rounded-md"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-md bg-canvas-subtle">
            <BacktoBaseLoader size="sm" label="Generating QR…" />
          </div>
        )}
      </div>
      {downloadName && dataUrl && (
        <button type="button" onClick={handleDownload} className="btn-secondary py-1.5 text-xs">
          <Download className="h-3.5 w-3.5" />
          Download PNG
        </button>
      )}
    </div>
  );
};
