# 🖼️ PixelLab

**Image processing in the browser: grayscale, blur, sharpen, Sobel edge detection, Otsu thresholding and a live histogram.**

PixelLab is a web app built with HTML, CSS and JavaScript. It uses the HTML **Canvas API** to read an image as raw pixels and applies classic image processing algorithms to them, written from scratch with no libraries. Images are processed on your own device and are never uploaded anywhere.

🔗 **Live demo:** https://misbah-nawaz-cs.github.io/pixellab

![PixelLab screenshot](screenshot.png)

## Features

- **Upload any image**, or use the built-in sample image
- **Colour filters:** grayscale, invert, sepia
- **Automatic black-and-white threshold** using **Otsu's method**
- **3×3 convolution filters:** Gaussian blur, sharpen, emboss
- **Sobel edge detection**
- **Brightness and contrast** sliders with live preview
- **Combine filters** in any order, with **Undo** and **Reset**
- **Live RGB and brightness histogram** of the result
- Shows how many pixels were processed and how long it took
- **Download** the result as a PNG

## How it works

| Part | What happens |
|------|--------------|
| Pixels | The canvas gives the image as one long array: `[R, G, B, A, R, G, B, A, ...]`, each value from 0 to 255. Every filter reads this array and writes a new one. |
| Grayscale | Each pixel becomes its perceived brightness: `0.299·R + 0.587·G + 0.114·B`. |
| Convolution | For every pixel, the pixel and its 8 neighbours are multiplied by a 3×3 grid of weights (a *kernel*) and added up. Different kernels give blur, sharpen or emboss. |
| Gaussian blur | Kernel `[1 2 1 / 2 4 2 / 1 2 1] ÷ 16`: the centre counts most, so the image is smoothed. |
| Sobel edges | Two kernels measure how fast brightness changes horizontally (Gx) and vertically (Gy). Edge strength = `√(Gx² + Gy²)`. |
| Otsu threshold | Tries every threshold from 0 to 255 and picks the one that best separates dark and light pixels (largest between-class variance). |
| Histogram | Counts how many pixels have each value from 0 to 255 for red, green, blue and brightness. |

## Built with

- HTML5 and the Canvas API
- CSS3 (responsive layout)
- JavaScript (ES6), with all algorithms written by hand

## Run it locally

1. Download or clone this repository.
2. Open `index.html` in any modern browser.

No installation or server is needed.

## Author

**Misbah Nawaz**, BS Computer Science student at the University of Agriculture, Faisalabad, Pakistan
