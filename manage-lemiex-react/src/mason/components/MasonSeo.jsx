import { useEffect } from 'react';

const ensureMeta = (name) => {
  let node = document.querySelector(`meta[name="${name}"]`);
  if (!node) {
    node = document.createElement('meta');
    node.setAttribute('name', name);
    document.head.appendChild(node);
  }
  return node;
};

const MasonSeo = ({ title, description }) => {
  useEffect(() => {
    const prevTitle = document.title;
    const meta = ensureMeta('description');
    const prevDesc = meta.getAttribute('content') || '';

    document.title = title;
    meta.setAttribute('content', description);

    return () => {
      document.title = prevTitle;
      meta.setAttribute('content', prevDesc);
    };
  }, [title, description]);

  return null;
};

export default MasonSeo;
