"use client";

import { useEffect, useState } from 'react';
import { ImageIcon } from 'lucide-react';
import ImageLightbox from '@/components/ui/ImageLightbox';
import { useAuthApi } from '@/hooks/useAuthApi';
import { fetchAttachmentBlob } from '@/services/attachments/download-remote';

interface ImageData {
  url: string;
  fileUrl?: string;
  filename?: string;
  contentType?: string;
  byteSize?: number;
}

interface ImageGalleryProps {
  images: ImageData[];
  title?: string;
  variant?: 'default' | 'compact';
  className?: string;
}

export default function ImageGallery({
  images,
  title = 'Attachments',
  variant = 'default',
  className = ''
}: ImageGalleryProps) {
  const { api } = useAuthApi({
    scope: "openid profile email read:current_user",
  });
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [resolvedImages, setResolvedImages] = useState<ImageData[]>(images);

  useEffect(() => {
    let cancelled = false;
    const objectUrls: string[] = [];

    setResolvedImages(images);

    void (async () => {
      const next = await Promise.all(
        images.map(async (image) => {
          if (!image.url || image.url.startsWith("blob:")) {
            return image;
          }

          const blob = await fetchAttachmentBlob(image.url, api);
          if (!blob) {
            return image;
          }

          const objectUrl = URL.createObjectURL(blob);
          objectUrls.push(objectUrl);
          return {
            ...image,
            url: objectUrl,
            fileUrl: image.fileUrl || image.url,
          };
        }),
      );

      if (!cancelled) {
        setResolvedImages(next);
      }
    })();

    return () => {
      cancelled = true;
      for (const objectUrl of objectUrls) {
        if (typeof URL.revokeObjectURL === "function") {
          URL.revokeObjectURL(objectUrl);
        }
      }
    };
  }, [api, images]);

  if (!images || images.length === 0) {
    return null;
  }

  const openLightbox = (index: number) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const gridClasses = variant === 'compact' 
    ? 'grid grid-cols-2 md:grid-cols-3 gap-2'
    : 'grid grid-cols-2 md:grid-cols-3 gap-4';
    
  const imageClasses = variant === 'compact'
    ? 'w-full h-24 object-cover rounded border cursor-pointer hover:opacity-90 transition-opacity'
    : 'w-full h-32 object-cover rounded-lg border cursor-pointer hover:opacity-90 transition-opacity';

  return (
    <>
      <div className={className}>
        {variant === 'default' && (
          <h3 className="font-semibold mb-2 flex items-center gap-2">
            <ImageIcon className="h-4 w-4" />
            {title} ({images.length})
          </h3>
        )}
        <div className={gridClasses}>
          {resolvedImages.map((image, index) => (
            <div 
              key={index} 
              className="relative group cursor-pointer"
              onClick={() => openLightbox(index)}
            >
              <img
                src={image.url}
                alt={image.filename || `Attachment ${index + 1}`}
                className={imageClasses}
              />
              <div 
                className={`absolute bottom-0 left-0 right-0 bg-black bg-opacity-50 text-white text-xs p-${variant === 'compact' ? '1' : '2'} ${variant === 'compact' ? 'rounded-b' : 'rounded-b-lg'} opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none`}
              >
                {image.filename || `Image ${index + 1}`}
              </div>
            </div>
          ))}
        </div>
      </div>

      <ImageLightbox
        images={resolvedImages}
        isOpen={lightboxOpen}
        initialIndex={lightboxIndex}
        onClose={() => setLightboxOpen(false)}
      />
    </>
  );
}
