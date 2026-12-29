import { useState, useEffect } from 'react';
import Navbar from '../components/Navbar';
import Hero from '../components/Hero';
import About from '../components/About';
import Features from '../components/Features';
import Why from '../components/Why';
import HowItWorks from '../components/HowItWorks';
import Security from '../components/Security';
import FAQ from '../components/FAQ';
import Feedback from '../components/Feedback';
import Footer from '../components/Footer';
import DownloadModal from '../components/DownloadModal';
import { useScrollMotion } from '../hooks/useScrollMotion';

export default function Home() {
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState({
    version: 'v1.1.1',
    size: '~118 MB',
    downloadUrl: 'https://github.com/SudeeptoBhakat/Jewellosoft/releases/latest',
    releasePage: 'https://github.com/SudeeptoBhakat/Jewellosoft/releases/latest'
  });

  useScrollMotion();

  useEffect(() => {
    async function fetchRelease() {
      try {
        const res = await fetch('https://api.github.com/repos/SudeeptoBhakat/Jewellosoft/releases/latest', {
          headers: { Accept: 'application/vnd.github.v3+json' }
        });
        if (!res.ok) return;
        const data = await res.json();
        const version = data.tag_name || 'v1.1.1';
        const releasePage = data.html_url || 'https://github.com/SudeeptoBhakat/Jewellosoft/releases/latest';
        const exeAsset = data.assets?.find(
          (a) => a.name.endsWith('.exe') && !a.name.endsWith('.blockmap')
        );
        const downloadUrl = exeAsset ? exeAsset.browser_download_url : releasePage;
        const sizeBytes = exeAsset ? exeAsset.size : 0;
        const size = sizeBytes ? `~${(sizeBytes / (1024 * 1024)).toFixed(0)} MB` : '~118 MB';

        setReleaseInfo({ version, size, downloadUrl, releasePage });
      } catch {
        // Keep the default release details if GitHub is unreachable.
      }
    }

    fetchRelease();
  }, []);

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar onOpenDownload={() => setDownloadModalOpen(true)} />
      <main id="main-content">
        <Hero onOpenDownload={() => setDownloadModalOpen(true)} />
        <About />
        <Features />
        <Why />
        <HowItWorks />
        <Security />
        <FAQ />
        <Feedback />
      </main>
      <Footer onOpenDownload={() => setDownloadModalOpen(true)} releaseInfo={releaseInfo} />
      <DownloadModal
        isOpen={downloadModalOpen}
        onClose={() => setDownloadModalOpen(false)}
        releaseInfo={releaseInfo}
      />
    </>
  );
}
