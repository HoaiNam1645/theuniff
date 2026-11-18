import { useEffect } from 'react';

const Introduce = () => {
    useEffect(() => {
        window.location.replace('/introduce.html');
    }, []);

    return null;
};

export default Introduce;
