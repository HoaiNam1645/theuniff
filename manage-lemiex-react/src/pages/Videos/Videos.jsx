import { useState, useEffect } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Clapperboard, Video as VideoIcon, Play, ExternalLink } from 'lucide-react';
import orderService from '../../services/orderService';
import LoadingSpinner from '../../components/LoadingSpinner/LoadingSpinner';
import Pagination from '../../components/Pagination/Pagination';
import './Videos.css';
import PageHeader from '../../components/PageHeader/PageHeader';

const Videos = () => {
    const { t } = useTranslation();
    const [searchParams, setSearchParams] = useSearchParams();
    const navigate = useNavigate();

    const [loading, setLoading] = useState(true);
    const [videoItems, setVideoItems] = useState([]);
    const [pagination, setPagination] = useState({
        currentPage: 1,
        perPage: 20,
        total: 0,
        lastPage: 1,
    });
    const [searchOrderItemId, setSearchOrderItemId] = useState(searchParams.get('order_item_id') || '');
    const [searchOrderId, setSearchOrderId] = useState(searchParams.get('order_id') || '');
    const [playingVideo, setPlayingVideo] = useState(null);

    useEffect(() => {
        fetchVideos();
    }, [searchParams]);

    const fetchVideos = async () => {
        try {
            setLoading(true);
            const params = {
                page: searchParams.get('page') || 1,
                per_page: searchParams.get('per_page') || 20,
            };

            if (searchParams.get('order_id')) {
                params.order_id = searchParams.get('order_id');
            }
            if (searchParams.get('order_item_id')) {
                params.order_item_id = searchParams.get('order_item_id');
            }

            const response = await orderService.getAllVideos(params);

            if (response && response.status && response.data) {
                setVideoItems(response.data);
                setPagination({
                    currentPage: response.pagination?.current_page || 1,
                    perPage: response.pagination?.per_page || 20,
                    total: response.pagination?.total || 0,
                    lastPage: response.pagination?.last_page || 1,
                });
            }
        } catch (err) {
            console.error('Failed to fetch videos:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleSearch = (e) => {
        e.preventDefault();
        const params = new URLSearchParams();
        if (searchOrderItemId) params.set('order_item_id', searchOrderItemId);
        if (searchOrderId) params.set('order_id', searchOrderId);
        params.set('page', '1');
        setSearchParams(params);
    };

    const handleClearSearch = () => {
        setSearchOrderItemId('');
        setSearchOrderId('');
        setSearchParams(new URLSearchParams());
    };

    const handlePageChange = (newPage) => {
        const params = new URLSearchParams(searchParams);
        params.set('page', newPage.toString());
        setSearchParams(params);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handlePerPageChange = (newPerPage) => {
        const params = new URLSearchParams(searchParams);
        params.set('per_page', newPerPage.toString());
        params.set('page', '1');
        setSearchParams(params);
    };

    // Get video URL from video object or string
    const getVideoUrl = (video) => {
        if (typeof video === 'string') {
            return video;
        }
        return video?.url || '';
    };

    // Get video filename
    const getVideoFilename = (video) => {
        if (typeof video === 'string') {
            try {
                const parts = video.split('/');
                let fileName = parts[parts.length - 1];
                return decodeURIComponent(fileName.split('?')[0]);
            } catch {
                return 'Video';
            }
        }
        return video?.filename || 'Video';
    };

    const goToOrderDetail = (orderId) => {
        navigate(`/orders/${orderId}`);
    };

    const handlePlayVideo = (videoKey) => {
        setPlayingVideo(playingVideo === videoKey ? null : videoKey);
    };

    return (
        <div className="videos-page">
            {/* Page Header */}
            <PageHeader title={t('videos.title', 'Production Videos')}>
                <div className="header-stats">
                    <div className="stat-badge">
                        <span className="stat-icon"><Clapperboard size={20} /></span>
                        <span className="stat-value">{pagination.total}</span>
                        <span className="stat-label">{t('videos.items', 'Items')}</span>
                    </div>
                </div>
            </PageHeader>

            {/* Search Bar */}
            <div className="videos-filters">
                <form className="videos-search-form" onSubmit={handleSearch}>
                    <div className="search-input-group">
                        <input
                            type="text"
                            placeholder={t('videos.search.orderId', 'Search by Order ID...')}
                            value={searchOrderId}
                            onChange={(e) => setSearchOrderId(e.target.value)}
                        />
                    </div>
                    <div className="search-input-group">
                        <input
                            type="text"
                            placeholder={t('videos.search.itemId', 'Search by Item ID...')}
                            value={searchOrderItemId}
                            onChange={(e) => setSearchOrderItemId(e.target.value)}
                        />
                    </div>
                    <button type="submit" className="btn-search">{t('videos.search.searchBtn', 'Search')}</button>
                    <button type="button" className="btn-clear" onClick={handleClearSearch}>{t('videos.search.clearBtn', 'Clear')}</button>
                </form>
            </div>

            {/* Content */}
            <div className="videos-content">
                {loading ? (
                    <div className="videos-loading">
                        <LoadingSpinner />
                        <p>{t('videos.loading', 'Loading videos...')}</p>
                    </div>
                ) : videoItems.length === 0 ? (
                    <div className="videos-empty">
                        <span className="empty-icon"><VideoIcon size={24} /></span>
                        <h3>{t('videos.empty.title', 'No videos found')}</h3>
                        <p>{t('videos.empty.description', 'There are no production videos matching your criteria.')}</p>
                    </div>
                ) : (
                    <div className="videos-sections">
                        {videoItems.map((item) => (
                            <div key={item.order_item_id} className="video-section">
                                {/* Section Header: OrderID => ItemID */}
                                <div className="section-header">
                                    <div className="section-title">
                                        <span className="order-id" onClick={() => goToOrderDetail(item.order_id)}>
                                            {item.order_id}
                                        </span>
                                        <span className="arrow">→</span>
                                        <span className="item-id">{item.order_item_id}</span>
                                    </div>
                                    <div className="section-meta">
                                        <span className="product-name">{item.product_name}</span>
                                        {item.color && <span className="product-attr">{item.color}</span>}
                                        {item.size && <span className="product-attr">{item.size}</span>}
                                        <span className="video-count">{item.video_count} {item.video_count > 1 ? t('videos.counts', 'videos') : t('videos.count', 'video')}</span>
                                    </div>
                                </div>

                                {/* Video Cards Grid */}
                                <div className="video-cards">
                                    {item.videos.map((video, idx) => {
                                        const videoKey = `${item.order_item_id}-${idx}`;
                                        const isPlaying = playingVideo === videoKey;
                                        const videoUrl = getVideoUrl(video);
                                        const videoFilename = getVideoFilename(video);

                                        return (
                                            <div key={idx} className="video-card">
                                                <div className="video-card-player">
                                                    {isPlaying ? (
                                                        <video
                                                            controls
                                                            autoPlay
                                                            playsInline
                                                            className="video-element"
                                                        >
                                                            <source src={videoUrl} type="video/mp4" />
                                                            <source src={videoUrl} type="video/webm" />
                                                            Your browser does not support video playback.
                                                        </video>
                                                    ) : (
                                                        <div className="video-thumbnail" onClick={() => handlePlayVideo(videoKey)}>
                                                            <div className="play-btn">
                                                                <Play size={24} fill="currentColor" />
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="video-card-info">
                                                    <span className="video-number">{String(idx + 1).padStart(2, '0')}</span>
                                                    <span className="video-filename" title={videoFilename}>
                                                        {videoFilename}
                                                    </span>
                                                    <a
                                                        href={videoUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="video-link"
                                                    >
                                                        <ExternalLink size={16} />
                                                    </a>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Pagination */}
            <Pagination
                currentPage={pagination.currentPage}
                lastPage={pagination.lastPage}
                perPage={pagination.perPage}
                total={pagination.total}
                onPageChange={handlePageChange}
                onPerPageChange={handlePerPageChange}
                itemName="items"
            />
        </div>
    );
};

export default Videos;
