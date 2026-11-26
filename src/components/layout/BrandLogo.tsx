import Image from 'next/image';

export function BrandLogo() {
    return <span className="brand-lockup">
        <Image src="/images/logo.jpeg" alt="" width={36} height={26} className="brand-mark" />
        <span>Belgaum Today</span>
    </span>;
}
