# FindTrainRealTime illustrations

The [day and night panoramas](../public/art/) are generated travel illustrations. Their skyline brings together the Gateway of India, Qutub Minar, Taj Mahal, Sanchi Stupa, Mysore Palace, Howrah Bridge and Tawang Monastery. The landmarks represent different regions of India. They do not share a single railway line.

## Updating the panorama

1. Keep both versions aligned. The small card and wide illustration should have the same seven landmarks in the same order.
2. Check the hotspot positions and station links in [ExploreIndia.tsx](../src/ui/ExploreIndia.tsx) at narrow and wide widths. Tawang includes a road connection.
3. Run the development server and follow the [graphics rebuild steps](../scripts/README.md#brand-prints-and-photo-credits) to regenerate preview cards.
4. Verify loading, dark mode, reduced motion and legibility. Follow the [brand guide](brand/README.md) for spacing and colour.

The train thumbnails and ride posters are drawn in [TrainArt](../src/TrainArt.tsx) and [Panorama](../src/Panorama.tsx). The [photo archive](../src/core/photographs.json) holds real photographs with individual credits. Keep illustrative and photographic assets clearly distinguished.
