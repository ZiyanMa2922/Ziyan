// WEATHER DATA

let weather = {
  temperature: 8,
  feelsLike: 3,
  humidity: 45,
  sunlight: 550,
  windSpeed: 15,
  windDirection: 270
};

let sliders = {};


// FLUID BACKGROUND

let fluidImage;
let time = 0;
let particleCol;


// WIND PARTICLES

let particles = [];
let maxParticles = 1800;
let particleLength = 8;


// BODY SEGMENTATION

let bodySegmentation;
let video;
let maskData;

let maskThreshold = 195;


// PRELOAD

function preload() {

  bodySegmentation = ml5.bodySegmentation(
    "SelfieSegmentation",
    {
      maskType: "background",
      modelType: "general",
      runtime: "tfjs"
    }
  );

}


// SETUP

function setup() {

  pixelDensity(1);

  let canvas = createCanvas(800, 600);
  canvas.parent("canvas-holder");

  frameRate(30);

  fluidImage = createImage(220, 165);

  // Camera
  video = createCapture(VIDEO, () => {
    bodySegmentation.detectStart(video, gotBody);
  });

  video.size(width, height);
  video.hide();

  // Create wind particles
  for (let i = 0; i < maxParticles; i++) {
    particles.push(new WindParticle());
  }

  // Weather sliders
  addSlider("temperature", "Temperature °C", -20, 45);
  addSlider("feelsLike", "Feels like °C", -30, 50);
  addSlider("humidity", "Humidity %", 0, 100);
  addSlider("sunlight", "Solar radiation W/m²", 0, 1000);
  addSlider("windSpeed", "Wind km/h", 0, 60);
  addSlider("windDirection", "Wind direction °", 0, 360);

  let button = createButton("Brooklyn Now");
  button.parent("controls");
  button.mousePressed(loadWeather);

  loadWeather();
}


// DRAW

function draw() {

  drawFluidBackground();

  drawWind();

  drawInformation();

}


// FLUID BACKGROUND

function drawFluidBackground() {

  time += 0.004 + weather.windSpeed * 0.0006;

  // Cold colors
  let cold = [
    color(55, 86, 150),
    color(117, 168, 210),
    color(222, 240, 250)
  ];

  // Mild colors
  let mild = [
    color(118, 132, 185),
    color(176, 191, 224),
    color(242, 242, 255)
  ];

  // Warm colors
  let warm = [
    color(203, 119, 105),
    color(241, 173, 129),
    color(255, 239, 208)
  ];

  let palette = [];

  // Temperature controls color
  if (weather.temperature <= 18) {

    let t = constrain(
      map(weather.temperature, -20, 18, 0, 1),
      0, 1
    );

    for (let i = 0; i < 3; i++) {
      palette[i] = lerpColor(cold[i], mild[i], t);
    }

    particleCol = lerpColor(
      color(255, 190, 120),
      color(255, 220, 155),
      t
    );

  } else {

    let t = constrain(
      map(weather.temperature, 18, 45, 0, 1),
      0, 1
    );

    for (let i = 0; i < 3; i++) {
      palette[i] = lerpColor(mild[i], warm[i], t);
    }

    particleCol = lerpColor(
      color(255, 220, 155),
      color(145, 215, 255),
      t
    );
  }

  let dark = palette[0].levels;
  let mid = palette[1].levels;
  let bright = palette[2].levels;

  // Humidity controls fog
  let fog = constrain(
    map(weather.humidity, 0, 100, 0, 0.28),
    0, 0.28
  );

  // Sunlight controls brightness
  let light = constrain(
    map(weather.sunlight, 0, 1000, 0.72, 1),
    0.72, 1
  );

  fluidImage.loadPixels();

  for (let y = 0; y < fluidImage.height; y++) {
    for (let x = 0; x < fluidImage.width; x++) {

      let X = x / fluidImage.width * 5;
      let Y = y / fluidImage.height * 4;

      // Fluid pattern
      let a = sin(X * 1.1 + Y * 0.6 + time * 0.8);
      let b = cos(Y * 1.4 - X * 0.7 + time * 0.6);

      let z = sin(
        X * 1.9 + Y * 2 +
        a * 2.3 + b +
        sin(X * 0.8 + time)
      );

      z += cos(
        Y * 1.8 - b * 2 + time * 0.5
      ) * 0.6;

      let n = constrain(0.5 + z * 0.27, 0, 1);

      n = n * n * (3 - 2 * n);

      let index = (x + y * fluidImage.width) * 4;

      // Pixel colors
      for (let i = 0; i < 3; i++) {

        let c;

        if (n < 0.55) {
          c = lerp(dark[i], mid[i], n / 0.55);
        } else {
          c = lerp(mid[i], bright[i], (n - 0.55) / 0.45);
        }

        c = lerp(c, bright[i], fog);

        fluidImage.pixels[index + i] = c * light;
      }

      fluidImage.pixels[index + 3] = 255;
    }
  }

  fluidImage.updatePixels();

  image(fluidImage, 0, 0, width, height);
}


// DRAW WIND

function drawWind() {

  let angle = radians(weather.windDirection + 90);

  let density = constrain(
    map(weather.windSpeed, 0, 60, 0.04, 1),
    0.04, 1
  );

  for (let p of particles) {
    p.update(angle, density);
    p.display();
  }

}


// WIND PARTICLE CLASS

class WindParticle {

  constructor() {
    this.reset();
    this.age = random(this.life);
  }

  reset() {

    this.x = random(width);
    this.y = random(height);

    this.speed = random(0.55, 1.55);
    this.opacity = random(80, 210);

    this.threshold = random(1);
    this.visibility = 0;

    this.age = 0;
    this.life = random(100, 240);

    this.angle = radians(weather.windDirection + 90);

    this.turn = random([-1, 1]);
  }


  update(windAngle, density) {

    // Return to the original wind direction
    let difference = windAngle - this.angle;

    this.angle += atan2(
      sin(difference),
      cos(difference)
    ) * 0.15;

    let speed = min(
      weather.windSpeed * 0.095 * this.speed,
      10
    );

    // Reset particles inside the body
    if (insideBody(this.x, this.y)) {
      this.reset();
      return;
    }

    // Check if the direction is blocked
    if (this.blocked(this.angle)) {

      let found = false;

      // Try different directions
      for (let i = 1; i <= 4; i++) {

        for (let side of [this.turn, -this.turn]) {

          let newAngle =
            this.angle + side * i * PI / 4;

          if (!this.blocked(newAngle)) {

            this.angle = newAngle;
            this.turn = side;

            found = true;
            break;
          }
        }

        if (found) break;
      }

      if (!found) speed = 0;
    }

    // Move particle
    let nextX = this.x + cos(this.angle) * speed;
    let nextY = this.y + sin(this.angle) * speed;

    if (!insideBody(nextX, nextY)) {
      this.x = nextX;
      this.y = nextY;
    }

    // Canvas boundaries
    if (this.x > width + 10) this.x = -10;
    if (this.x < -10) this.x = width + 10;

    if (this.y > height + 10) this.y = -10;
    if (this.y < -10) this.y = height + 10;

    // Random particle density
    let target = this.threshold < density ? 1 : 0;

    this.visibility = lerp(
      this.visibility, target, 0.05
    );

    // Particle lifespan
    this.age++;

    if (this.age >= this.life) {
      this.reset();
    }
  }


  // Check the area in front of the particle

  blocked(angle) {

    return (
      insideBody(
        this.x + cos(angle) * 6,
        this.y + sin(angle) * 6
      ) ||
      insideBody(
        this.x + cos(angle) * 12,
        this.y + sin(angle) * 12
      )
    );

  }


  display() {

    if (insideBody(this.x, this.y)) return;

    let fade = constrain(
      min(this.age / 15, (this.life - this.age) / 20),
      0, 1
    );

    let alpha = this.opacity * this.visibility * fade;

    if (alpha < 1) return;

    let endX = this.x - cos(this.angle) * particleLength;
    let endY = this.y - sin(this.angle) * particleLength;

    // Keep particles outside the body
    if (
      insideBody(endX, endY) ||
      insideBody(
        (this.x + endX) / 2,
        (this.y + endY) / 2
      )
    ) return;

    stroke(
      red(particleCol),
      green(particleCol),
      blue(particleCol),
      alpha
    );

    strokeWeight(1);

    // Fixed particle length
    line(this.x, this.y, endX, endY);
  }
}


// GET BODY SEGMENTATION

function gotBody(result) {

  maskData = result.imageData;

}


// CHECK BODY COLLISION

function insideBody(x, y) {

  if (!maskData) return false;

  if (
    x < 0 || x >= width ||
    y < 0 || y >= height
  ) return false;

  // Match the mirrored camera position
  let mx = floor(
    (1 - x / width) * maskData.width
  );

  let my = floor(
    y / height * maskData.height
  );

  mx = constrain(mx, 0, maskData.width - 1);
  my = constrain(my, 0, maskData.height - 1);

  let index = (mx + my * maskData.width) * 4;

  // Check if the pixel belongs to the body
  return maskData.data[index + 3] > maskThreshold;

}


// WEATHER INFORMATION

function drawInformation() {

  noStroke();
  fill(255);

  textSize(13);
  textAlign(RIGHT, BOTTOM);

  let info = [
    "Temperature: " + nf(weather.temperature, 0, 1) + "°C",
    "Feels like: " + nf(weather.feelsLike, 0, 1) + "°C",
    "Humidity: " + round(weather.humidity) + "%",
    "Wind: " + nf(weather.windSpeed, 0, 1) + " km/h",
    "Wind direction: " + round(weather.windDirection) + "°"
  ];

  for (let i = 0; i < info.length; i++) {

    text(
      info[i],
      width - 20,
      height - 100 + i * 20
    );

  }
}


// WEATHER SLIDERS

function addSlider(key, label, minValue, maxValue) {

  let box = createElement("label");
  box.parent("controls");

  createSpan(label).parent(box);

  let slider = createSlider(
    minValue, maxValue, weather[key], 1
  );

  slider.parent(box);
  sliders[key] = slider;

  slider.input(() => {

    weather[key] = slider.value();

    select("#status").html("Demo weather");

  });
}


// OPEN-METEO API

async function loadWeather() {

  let url =
    "https://api.open-meteo.com/v1/forecast" +
    "?latitude=40.6782&longitude=-73.9442" +
    "&current=temperature_2m,apparent_temperature," +
    "relative_humidity_2m,shortwave_radiation," +
    "wind_speed_10m,wind_direction_10m" +
    "&timezone=America%2FNew_York";

  try {

    let response = await fetch(url);

    if (!response.ok) {
      throw new Error("Weather request failed");
    }

    let data = await response.json();
    let w = data.current;

    let values = {
      temperature: w.temperature_2m,
      feelsLike: w.apparent_temperature,
      humidity: w.relative_humidity_2m,
      sunlight: w.shortwave_radiation,
      windSpeed: w.wind_speed_10m,
      windDirection: w.wind_direction_10m
    };

    if (!Object.values(values).every(Number.isFinite)) {
      throw new Error("Incomplete weather data");
    }

    weather = values;

    for (let key in sliders) {
      sliders[key].value(weather[key]);
    }

    select("#status").html(
      "Brooklyn · " + w.time.replace("T", " ")
    );

  } catch (error) {

    console.error(error);

    select("#status").html(
      "Weather unavailable · Using last available values"
    );

  }
}