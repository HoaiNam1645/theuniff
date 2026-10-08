import { useState, useCallback, useEffect } from 'react';

/**
 * Hook to find first valid image URL from a list
 * Useful for background images where onError is not available
 */
export const useFallbackImage = (urls = []) => {
    const [validUrl, setValidUrl] = useState(urls[0] || null);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        if (!urls || urls.length === 0) {
            setValidUrl(null);
            setIsLoading(false);
            return;
        }

        let cancelled = false;
        setIsLoading(true);

        const tryUrls = async () => {
            for (const url of urls) {
                if (cancelled) return;

                try {
                    const img = new Image();
                    await new Promise((resolve, reject) => {
                        img.onload = resolve;
                        img.onerror = reject;
                        img.src = url;
                    });

                    if (!cancelled) {
                        setValidUrl(url);
                        setIsLoading(false);
                        return;
                    }
                } catch {
                    // Try next URL
                    continue;
                }
            }

            // All URLs failed
            if (!cancelled) {
                setValidUrl(null);
                setIsLoading(false);
            }
        };

        tryUrls();

        return () => {
            cancelled = true;
        };
    }, [JSON.stringify(urls)]);

    return { validUrl, isLoading };
};

/**
 * Image component with fallback URL support
 * Tries multiple URLs until one loads successfully
 * @param {string} src - Primary image source
 * @param {string[]} fallbackUrls - Array of fallback URLs to try
 * @param {function} onValidUrl - Callback when a valid URL is found (receives the valid URL)
 */
const FallbackImage = ({
    src,
    fallbackUrls = [],
    alt = '',
    className = '',
    style = {},
    onValidUrl,
    ...props
}) => {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [hasError, setHasError] = useState(false);
    const [validatedUrl, setValidatedUrl] = useState(null);

    // Build array of all URLs to try
    const allUrls = src ? [src, ...fallbackUrls.filter(url => url !== src)] : fallbackUrls;

    const handleError = useCallback(() => {
        if (currentIndex < allUrls.length - 1) {
            // Try next URL
            setCurrentIndex(prev => prev + 1);
        } else {
            // All URLs failed
            setHasError(true);
        }
    }, [currentIndex, allUrls.length]);

    const handleLoad = useCallback(() => {
        const url = allUrls[currentIndex];
        setValidatedUrl(url);
        if (onValidUrl) {
            onValidUrl(url);
        }
    }, [currentIndex, allUrls, onValidUrl]);

    // Don't render if no URLs or all failed
    if (allUrls.length === 0 || hasError) {
        return null;
    }

    return (
        <img
            src={allUrls[currentIndex]}
            alt={alt}
            className={className}
            style={style}
            onError={handleError}
            onLoad={handleLoad}
            {...props}
        />
    );
};

export default FallbackImage;
