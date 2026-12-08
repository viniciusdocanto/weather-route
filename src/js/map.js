export let map = null;
export let routeLayer = null;
export let markersLayer = null;
let basemapLayer = null;

export function initMap() {
    map = L.map('map').setView([-14.235, -51.925], 4);

    // Basemap VECTOR da CARTO via plugin leaflet-maplibre-gl.
    // O raster (rastertiles/*.png) foi aposentado pela CARTO: sempre responde com watermark "API KEY REQUIRED".
    // Pegadinha atual da CARTO: o style.json embute as URLs de tile com "?key=" (que responde 403);
    // o parametro que funciona e "?api_key=". Buscamos o style e normalizamos o parametro.
    const CARTO_KEY = 'cb1_5n91_1_832e0bc87a47ae7c17bb90ef';
    loadCartoStyle(CARTO_KEY).then(style => {
        basemapLayer = L.maplibreGL({ style: style }).addTo(map);
        try {
            const ml = basemapLayer.getMaplibreMap();
            ml.on('error', e => console.warn('[maplibre]', e && e.error ? e.error.message : e));
        } catch (e) { /* noop */ }
    }).catch(e => {
        console.error('Falha ao carregar basemap CARTO:', e);
        basemapLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            attribution: '&copy; Esri'
        }).addTo(map);
    });

    markersLayer = L.layerGroup().addTo(map);
}

async function loadCartoStyle(key) {
    const res = await fetch(`https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json?api_key=${key}`);
    if (!res.ok) throw new Error('style.json ' + res.status);
    const style = await res.json();
    const fix = (u) => typeof u === 'string' ? u.replace(/([?&])key=/, '$1api_key=') : u;
    for (const src of Object.values(style.sources || {})) {
        if (src.tiles) src.tiles = src.tiles.map(fix);
        if (src.url) src.url = fix(src.url);
    }
    style.glyphs = fix(style.glyphs);
    style.sprite = Array.isArray(style.sprite) ? style.sprite.map(s => ({ id: s.id, url: fix(s.url) })) : fix(style.sprite);
    return style;
}

export function updateMapRoute(routeGeoJSON, isFirstSearch) {
    if (routeLayer) map.removeLayer(routeLayer);

    routeLayer = L.geoJSON({
        type: "Feature",
        geometry: {
            type: "LineString",
            coordinates: routeGeoJSON
        }
    }, {
        style: { color: '#6366f1', weight: 6, opacity: 0.8 }
    }).addTo(map);

    map.invalidateSize();

    try {
        const bounds = routeLayer.getBounds();
        if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [50, 50], animate: !isFirstSearch });
        }
    } catch (e) {
        console.warn("Erro ao calcular bounds:", e);
    }

    // o basemap vector (MapLibre) pode ter sido criado com o container escondido (0x0);
    // sem resize() ele nao busca tiles
    try {
        if (basemapLayer && basemapLayer.getMaplibreMap) {
            const ml = basemapLayer.getMaplibreMap();
            if (ml) ml.resize();
        }
    } catch (e) { /* noop */ }
}

export function clearMarkers() {
    markersLayer.clearLayers();
}

export function addMarker(lat, lng, title, locationName, temp, condition) {
    const marker = L.marker([lat, lng]).addTo(markersLayer);
    marker.bindPopup(`
        <div style="text-align:center;">
            <strong>${title}</strong><br>
            ${locationName}<br>
            <span style="font-size:1.2em">${condition} ${temp}°C</span>
        </div>
    `);
}
