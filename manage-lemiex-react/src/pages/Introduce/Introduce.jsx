import React from 'react';

const Introduce = () => {
    return (
        <div style={{ width: '100vw', height: '100vh', overflow: 'hidden' }}>
            <iframe
                src="/introduce.html"
                style={{ width: '100%', height: '100%', border: 'none' }}
                title="Theuniff Introduction"
            />
        </div>
    );
};

export default Introduce;
