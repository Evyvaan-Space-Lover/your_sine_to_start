# your sine to start

A small drawing experiment (or app thingey) that turns paths into rotating circles using Fourier mathematics.

Draw something, and the application tries to recreate it using a collection of rotating vectors (epicycles). You can change how many Fourier components are used, experiment with animations, work with multiple layers and keyframes, and export your results.

The idea is pretty simple: what if a drawing could be represented entirely by sine waves?

<p align="center">
  <a href="https://sinewine.pages.dev/"><strong><i>la website</i></strong></a>
</p>


## How it works

The application treats a 2D drawing as a periodic signal.

Instead of working with its horizontal and vertical coordinates independently, we combine them into a single complex-valued function:

$$
z(t)=x(t)+iy(t)
$$

Here, $x(t)$ and $y(t)$ represent the horizontal and vertical positions of a point along the drawing.

The parameter $t$ represents progress around the path, with:

$$
0\leq t<1
$$

Since the drawing is treated as a closed path, its starting and ending positions connect.

### 1. Sampling the drawing

A mouse or finger produces points at irregular intervals. Using those points directly would give some parts of the drawing more influence than others.

To avoid this, the application first resamples the path at approximately equal distances.

For a path containing points $P_0,P_1,\ldots,P_m$, its total length is:

$$
L=\sum_{j=1}^{m}
\sqrt{(x_j-x_{j-1})^2+(y_j-y_{j-1})^2}
$$

For $N$ samples, the target distance of sample $k$ is:

$$
s_k=\frac{kL}{N}
$$

where:

$$
k=0,1,\ldots,N-1
$$

The corresponding point is found by linear interpolation along the path.

This gives the Fourier transform a more evenly distributed representation of the original drawing.

### 2. Converting the drawing into a complex signal

The sampled coordinates are converted into normalized coordinates:

$$
x_k=\frac{X_k}{W}-\frac12
$$

$$
y_k=\frac12-\frac{Y_k}{H}
$$

where $W$ and $H$ are the canvas dimensions.

The vertical coordinate is inverted because canvas coordinates increase downwards, whereas the mathematical Cartesian plane normally increases upwards.

Each sample becomes a complex number:

$$
z_k=x_k+iy_k
$$

This is useful because a complex number can represent a two-dimensional vector, and complex multiplication naturally describes rotation.

### 3. The Discrete Fourier Transform

A periodic signal can be represented as a sum of complex exponential functions.

For the sampled drawing, its Fourier coefficients are calculated using:

$$
C_k=\frac{1}{N}\sum_{n=0}^{N-1}
z_n e^{-i2\pi kn/N}
$$

Each coefficient describes the contribution of one frequency to the original path.

Using Euler's formula:

$$
e^{i\theta}=\cos(\theta)+i\sin(\theta)
$$

we can understand each frequency as a rotating vector.

The magnitude of a coefficient is:

$$
A_k=|C_k|
=\sqrt{\operatorname{Re}(C_k)^2+
\operatorname{Im}(C_k)^2}
$$

Its magnitude determines the radius of its corresponding circle, while its complex phase determines its initial angular position.

### 4. Calculating the Fourier Transform efficiently

Calculating the DFT directly requires approximately:

$$
O(N^2)
$$

operations.

Instead, this project uses a radix-2 Cooley–Tukey Fast Fourier Transform (FFT).

The algorithm rearranges the input using bit-reversal permutation and then combines smaller transforms in progressively larger stages.

At each stage, the calculations use complex twiddle factors:

$$
W_m^j=e^{-i2\pi j/m}
$$

The even and odd parts of a transform are combined using:

$$
X_k=E_k+W_m^kO_k
$$

$$
X_{k+m/2}=E_k-W_m^kO_k
$$

This reduces the computational complexity to:

$$
O(N\log_2N)
$$

The implementation also normalizes the resulting coefficients by dividing them by $N$.

### 5. Reconstructing the drawing

Once the Fourier coefficients have been calculated, the drawing can be reconstructed by adding the rotating vectors together.

The reconstructed position at time $t$ is:

$$
z(t)=\sum_{k\in S}C_ke^{i2\pi kt}
$$

where $S$ is the set of selected frequencies.

Expanding the complex multiplication gives:

$$
x(t)=\sum_{k\in S}
\left[
a_k\cos(2\pi kt)-b_k\sin(2\pi kt)
\right]
$$

$$
y(t)=\sum_{k\in S}
\left[
a_k\sin(2\pi kt)+b_k\cos(2\pi kt)
\right]
$$

where:

$$
C_k=a_k+ib_k
$$

Every term describes a rotating vector. Adding these vectors head-to-tail produces the final position of the drawing pen.

This is what creates the epicycle animation.

### 6. Choosing frequencies

Using every available frequency gives the full Fourier representation, but fewer frequencies make the reconstruction simpler.

The application ranks frequencies by the magnitude of their Fourier coefficients and selects the strongest ones.

The number of selected components can be adjusted.

This is a form of Fourier approximation: removing coefficients generally introduces reconstruction error, but retaining the strongest components often preserves the overall shape surprisingly well.

The reconstructed path is therefore an approximation of the original whenever frequencies are omitted.

## Animation and layers

There is more to the project than a single Fourier reconstruction.

- Multiple drawing layers can be created, duplicated, reordered and edited.
- Layers can use different colours, opacity and fill settings.
- Keyframes allow drawings to change over time.
- Fourier coefficients can be interpolated between keyframes.
- Epicycles can be displayed to make the individual rotating components visible.
- Animations can be previewed and exported.

The coefficient interpolation is performed separately on the real and imaginary components:

$$
C(t)=(1-\alpha)C_0+\alpha C_1
$$

where $0\leq\alpha\leq1$.

This allows the Fourier representation to transition between two keyframes.

## Running it

There is no build system or framework required.

1. Clone the repository.
2. Open `index.html` in a browser.
3. Start drawing.

The application uses HTML, CSS, JavaScript and the Canvas API.

## Exports

You can export:

- PNG images
- Sprite sheets
- Fourier data in JSON format

Saved Fourier data can also be imported again.

## Why I made this

I wanted to experiment with Fourier transforms outside the usual textbook examples.

We usually encounter Fourier mathematics when studying signals, sound, waves and frequency analysis. I thought it would be interesting to apply the same mathematics to something visual and see how far a collection of rotating vectors could go.

There's also another reason.

I'm working on a little game called **DUCKS OF THE REVOLUTION**. It's about sine waves, ducks and communism. Naturally, I needed a way to create assets using sine waves, and this seemed like a pretty interesting way to approach that.

So this project is partly a mathematical experiment and partly a tool for making things for the game.
