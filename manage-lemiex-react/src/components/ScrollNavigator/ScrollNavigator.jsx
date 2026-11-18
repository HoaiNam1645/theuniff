import { useState, useEffect } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import './ScrollNavigator.css';

const ScrollNavigator = () => {
    const [showButtons, setShowButtons] = useState(false);
    const [isAtTop, setIsAtTop] = useState(true);
    const [isAtBottom, setIsAtBottom] = useState(false);

    useEffect(() => {
        const handleScroll = () => {
            const scrollTop = window.scrollY;
            const scrollHeight = document.documentElement.scrollHeight;
            const clientHeight = document.documentElement.clientHeight;

            // Show buttons when scrolled more than 200px
            setShowButtons(scrollTop > 200);

            // Check if at top (within 100px)
            setIsAtTop(scrollTop < 100);

            // Check if at bottom (within 100px)
            setIsAtBottom(scrollTop + clientHeight >= scrollHeight - 100);
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
        handleScroll(); // Initial check

        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const scrollToTop = () => {
        window.scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    };

    const scrollToBottom = () => {
        window.scrollTo({
            top: document.documentElement.scrollHeight,
            behavior: 'smooth'
        });
    };

    if (!showButtons) return null;

    return (
        <div className="scroll-navigator">
            {/* Scroll to Top */}
            <button
                className={`scroll-nav-btn scroll-to-top ${isAtTop ? 'disabled' : ''}`}
                onClick={scrollToTop}
                disabled={isAtTop}
                title="Cuộn lên đầu trang"
                aria-label="Scroll to top"
            >
                <ChevronUp size={18} />
            </button>

            {/* Scroll to Bottom */}
            <button
                className={`scroll-nav-btn scroll-to-bottom ${isAtBottom ? 'disabled' : ''}`}
                onClick={scrollToBottom}
                disabled={isAtBottom}
                title="Cuộn xuống cuối trang"
                aria-label="Scroll to bottom"
            >
                <ChevronDown size={18} />
            </button>
        </div>
    );
};

export default ScrollNavigator;
