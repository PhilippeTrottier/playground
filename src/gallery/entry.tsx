import { StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { Gallery } from './Gallery.tsx';
import type { GalleryItem } from '../shared/metadata.ts';
import './gallery.css';

const root = document.getElementById('gallery-root');
const data = document.getElementById('gallery-data');
if (!root || !data?.textContent) throw new Error('Missing gallery markup or metadata.');
// This JSON is generated and validated by our own build, never supplied by visitors.
const items = JSON.parse(data.textContent) as GalleryItem[];
hydrateRoot(root, <StrictMode><Gallery items={items} base={import.meta.env.BASE_URL} /></StrictMode>);
