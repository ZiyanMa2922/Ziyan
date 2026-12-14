
// WEATHER DATA
let weather = {
  temperature: 8,
  humidity: 45,
  sunlight: 550,
  windSpeed: 15,
  windDirection: 270
};

let sliders = {};
let fluidImage, windLayer, particleCol;
let time = 0;
let dt = 1;

// WIND SETTINGS
let particles = [];
let maxParticles = 3000;
let trailFade = 28;
let flowBend = 0.12;
let bodyRange = 75;
let bodyPush = 0.9;
let backgroundShade = 18;
let comfortMin = 20;

// BODY SEGMENTATION
let bodySegmentation, video, maskData;
let gridSize = 10;
let cols, rows;
let bodyField = [];
let bodyMask;
let hasBody = false;

// CLOTHING SETTINGS
let useClothingImages = true;
let clothingImages = {};

let clothing = [
  { name: "T-shirt", warmth: 0, file: "tshirt.png" },
  { name: "Base Layer", warmth: 4, file: "base-layer.png" },
  { name: "Sweater", warmth: 8, file: "sweater.png" },
  { name: "Jacket", warmth: 12, file: "jacket.png" },
  { name: "Down Jacket", warmth: 22, file: "down-jacket.png" }
];

let wearItems = [];
let wearNeed = 0;
let wearProgress = 0;
let wearCount = 0;
let wearStart = 0;
let showWear = false;

let clothingInterval = 700;
let comfortRange = 30;

// PRELOAD
function preload() {
  bodySegmentation = ml5.bodySegmentation("SelfieSegmentation", {
    maskType: "background",
    modelType: "general",
    runtime: "tfjs"
  });
}

// SETUP
function setup() {
  pixelDensity(1);

  let canvas = createCanvas(800, 600);
  canvas.parent("canvas-holder");

  frameRate(60);

  fluidImage = createImage(160, 120);
  windLayer = createGraphics(width, height);
  windLayer.pixelDensity(1);
  windLayer.clear();

  cols = ceil(width / gridSize);
  rows = ceil(height / gridSize);
  bodyMask = createImage(cols, rows);

  video = createCapture({
    audio: false,
    video: {
      width: { ideal: width },
      height: { ideal: height },
      aspectRatio: { ideal: width / height }
    }
  }, () => {
    bodySegmentation.detectStart(video, gotBody);
  });

  video.size(width, height);
  video.hide();

  // Load clothing images
  if (useClothingImages) {
    for (let item of clothing) {
      loadImage(
        "assets/" + item.file,
        img => {
          clothingImages[item.name] = img;
        },
        () => {
          console.warn("Image unavailable:", item.file);
        }
      );
    }
  }

  // Create particles
  for (let i = 0; i < maxParticles; i++) {
    particles.push(new WindParticle());
  }

  // Weather sliders
  addSlider("temperature", "Temperature °C", -20, 45);
  addSlider("humidity", "Humidity %", 0, 100);
  addSlider("sunlight", "Solar radiation W/m²", 0, 1000);
  addSlider("windSpeed", "Wind km/h", 0, 60);
  addSlider("windDirection", "Wind direction °", 0, 360);

  // Location button
  let locationButton = createButton("My Location");
  locationButton.parent("actions");
  locationButton.mousePressed(getLocation);

  // Clothing button
  let wearButton = createButton("What should I wear?");
  wearButton.parent("actions");
  wearButton.mousePressed(recommendClothes);

  select("#status").html("Demo weather · Click My Location");

  drawInformation();
}

// DRAW
function draw() {
  dt = constrain(deltaTime / 33.33, 0.1, 2);

  updateWear();
  drawFluidBackground();
  drawWind();
  drawClothes();
}

// FLUID BACKGROUND
function drawFluidBackground() {
  time += (0.004 + weather.windSpeed * 0.0006) * dt;

  let cold = [
    color(75, 92, 128),
    color(143, 165, 188),
    color(218, 229, 238)
  ];

  let mild = [
    color(118, 132, 185),
    color(176, 191, 224),
    color(242, 242, 255)
  ];

  let warm = [
    color(203, 119, 105),
    color(241, 173, 129),
    color(255, 239, 208)
  ];

  let palette = [];

  // Temperature controls color
  if (weather.temperature <= 22.5) {
    let t = constrain(
      map(weather.temperature, -20, 22.5, 0, 1), 0, 1
    );

    for (let i = 0; i < 3; i++) {
      palette[i] = lerpColor(cold[i], mild[i], t);
    }

    particleCol = lerpColor(
      color(175, 220, 255),
      color(236, 238, 255), t
    );

  } else {
    let t = constrain(
      map(weather.temperature, 22.5, 45, 0, 1), 0, 1
    );

    for (let i = 0; i < 3; i++) {
      palette[i] = lerpColor(mild[i], warm[i], t);
    }

    particleCol = lerpColor(
      color(236, 238, 255),
      color(255, 225, 180), t
    );
  }

  let dark = palette[0].levels;
  let mid = palette[1].levels;
  let bright = palette[2].levels;

  let comfortMid = mild[1].levels;
  let comfortBright = mild[2].levels;

  // Humidity controls fog
  let fog = constrain(
    map(weather.humidity, 0, 100, 0, 0.28), 0, 0.28
  );

  // Sunlight controls brightness
  let light = constrain(
    map(weather.sunlight, 0, 1000, 0.72, 1), 0.72, 1
  );

  fluidImage.loadPixels();

  for (let y = 0; y < fluidImage.height; y++) {
    for (let x = 0; x < fluidImage.width; x++) {

      let X = x / fluidImage.width * 5;
      let Y = y / fluidImage.height * 4;

      // Sine and cosine fluid pattern
      let a = sin(X * 1.1 + Y * 0.6 + time * 0.8);
      let b = cos(Y * 1.4 - X * 0.7 + time * 0.6);

      let z = sin(
        X * 1.9 + Y * 2 +
        a * 2.3 + b +
        sin(X * 0.8 + time)
      );

      z += cos(Y * 1.8 - b * 2 + time * 0.5) * 0.6;

      let n = constrain(0.5 + z * 0.27, 0, 1);
      n = n * n * (3 - 2 * n);

      let index = (x + y * fluidImage.width) * 4;

      // Local thermal comfort
      let localMix = 0;

      if (hasBody && wearProgress > 0.001) {
        let px = x / fluidImage.width * width;
        let py = y / fluidImage.height * height;

        let d = distanceToBody(px, py);
        let f = constrain(1 - d / comfortRange, 0, 1);

        // Smooth transition around the body
        localMix = f * f * (3 - 2 * f) * wearProgress;
      }

      for (let i = 0; i < 3; i++) {
        let c;

        if (n < 0.55) {
          c = lerp(dark[i], mid[i], n / 0.55);
        } else {
          c = lerp(mid[i], bright[i], (n - 0.55) / 0.45);
        }

        // Neutral comfort color
        let comfortColor = lerp(
          comfortMid[i],
          comfortBright[i],
          n
        );

        // Clothing changes the local color
        c = lerp(c, comfortColor, localMix);
        c = lerp(c, bright[i], fog);

        fluidImage.pixels[index + i] = c * light;
      }

      fluidImage.pixels[index + 3] = 255;
    }
  }

  fluidImage.updatePixels();
  image(fluidImage, 0, 0, width, height);

  noStroke();
  fill(5, 12, 30, backgroundShade);
  rect(0, 0, width, height);
}

// DRAW WIND
function drawWind() {
  let angle = radians(weather.windDirection + 90);
  let speed = constrain(weather.windSpeed, 0, 60);
  let density = map(speed, 0, 60, 0.5, 1);
  let opacity = constrain(speed / 8, 0, 1);

  if (speed === 0) {
    windLayer.clear();
    return;
  }

  let ctx = windLayer.drawingContext;

  // Fade previous trails
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = `rgba(0,0,0,${trailFade / 255 * dt})`;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  let r = red(particleCol);
  let g = green(particleCol);
  let b = blue(particleCol);

  // Draw particle trails
  ctx.strokeStyle = `rgba(${r},${g},${b},${0.38 * opacity})`;
  ctx.lineWidth = 0.8;
  ctx.lineCap = "round";
  ctx.beginPath();

  for (let p of particles) {
    p.update(angle, speed, density);

    if (p.visible) {
      ctx.moveTo(p.oldX, p.oldY);
      ctx.lineTo(p.x, p.y);
    }
  }

  ctx.stroke();

  // Clear trails inside the body silhouette
  if (hasBody) {
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.drawImage(bodyMask.canvas, 0, 0, width, height);
    ctx.restore();
  }

  image(windLayer, 0, 0);

  // Draw bright particle heads
  let mainCtx = drawingContext;

  mainCtx.save();
  mainCtx.fillStyle = `rgba(${r},${g},${b},${0.8 * opacity})`;
  mainCtx.beginPath();

  for (let p of particles) {
    if (p.visible && p.spark) {
      mainCtx.rect(p.x, p.y, 1.3, 1.3);
    }
  }

  mainCtx.fill();
  mainCtx.restore();
}

// WIND PARTICLES
class WindParticle {
  constructor() {
    this.speed = random(0.65, 1.4);
    this.threshold = random(1);
    this.spark = random(1) < 0.7;

    this.reset();
    this.age = random(this.life);
  }

  reset() {
    this.x = random(width);
    this.y = random(height);
    this.angle = radians(weather.windDirection + 90);
    this.age = 0;
    this.life = random(100, 260);
    this.visible = false;
  }

  update(windAngle, windSpeed, density) {
    this.visible = false;

    if (this.threshold > density) return;

    // Particle lifetime
    this.age += dt;

    if (
      this.age > this.life ||
      (hasBody && insideBody(this.x, this.y))
    ) {
      this.reset();
      return;
    }

    this.oldX = this.x;
    this.oldY = this.y;

    // Main wind direction and gentle waves
    let position =
      this.x * cos(windAngle) +
      this.y * sin(windAngle);

    let wave =
      sin(position * 0.012 + time * 0.6) * flowBend +
      cos(position * 0.006 - time * 0.8) * 0.06;

    let targetAngle = windAngle + wave;

    // Same body interaction at every temperature
    if (hasBody) {
      let d = distanceToBody(this.x, this.y);

      if (d < bodyRange) {
        let f = constrain(1 - d / bodyRange, 0, 1);

        // Direction away from the body
        let nx =
          distanceToBody(this.x + gridSize, this.y) -
          distanceToBody(this.x - gridSize, this.y);

        let ny =
          distanceToBody(this.x, this.y + gridSize) -
          distanceToBody(this.x, this.y - gridSize);

        let len = sqrt(nx * nx + ny * ny);

        if (len > 0.001) {
          nx /= len;
          ny /= len;

          let vx = cos(targetAngle);
          let vy = sin(targetAngle);

          // Direction along the body contour
          let tx = -ny;
          let ty = nx;

          let inward = max(0, -(vx * nx + vy * ny));
          let side = vx * tx + vy * ty >= 0 ? 1 : -1;

          // Slide along the body
          vx += nx * inward * f + tx * side * inward * f;
          vy += ny * inward * f + ty * side * inward * f;

          // Gentle outward pressure
          vx += nx * bodyPush * f * f;
          vy += ny * bodyPush * f * f;

          targetAngle = atan2(vy, vx);
        }
      }
    }

    // Smooth turning
    let diff = targetAngle - this.angle;

    this.angle += atan2(
      sin(diff), cos(diff)
    ) * min(0.25 * dt, 1);

    // Particle speed
    let speed = min(
      windSpeed * 0.24 * this.speed, 12
    ) * dt;

    let nextX = this.x + cos(this.angle) * speed;
    let nextY = this.y + sin(this.angle) * speed;

    // Simple collision check
    if (
      hasBody &&
      (
        insideBody(nextX, nextY) ||
        insideBody(
          (this.x + nextX) / 2,
          (this.y + nextY) / 2
        )
      )
    ) {
      this.reset();
      return;
    }

    // Move particle
    this.x = nextX;
    this.y = nextY;

    // Canvas boundaries
    if (
      this.x < 0 || this.x >= width ||
      this.y < 0 || this.y >= height
    ) {
      this.x = (this.x + width) % width;
      this.y = (this.y + height) % height;
      this.angle = windAngle;
      return;
    }

    this.visible = true;
  }
}

// BODY SEGMENTATION
function gotBody(result) {
  if (!result || !result.imageData) return;

  maskData = result.imageData;
  updateBodyField();
}

function insideBody(x, y) {
  if (!maskData) return false;

  if (x < 0 || x >= width || y < 0 || y >= height) {
    return false;
  }

  let mx = constrain(
    floor((1 - x / width) * maskData.width),
    0, maskData.width - 1
  );

  let my = constrain(
    floor(y / height * maskData.height),
    0, maskData.height - 1
  );

  let index = (mx + my * maskData.width) * 4;

  return maskData.data[index + 3] > 195;
}

// BODY DISTANCE FIELD
function updateBodyField() {
  hasBody = false;
  bodyField = [];

  bodyMask.loadPixels();

  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {

      let body = insideBody(
        min(width - 1, x * gridSize + gridSize / 2),
        min(height - 1, y * gridSize + gridSize / 2)
      );

      bodyField.push(body ? 0 : 10000);

      let index = (x + y * cols) * 4;

      bodyMask.pixels[index] = 255;
      bodyMask.pixels[index + 1] = 255;
      bodyMask.pixels[index + 2] = 255;
      bodyMask.pixels[index + 3] = body ? 255 : 0;

      if (body) hasBody = true;
    }
  }

  bodyMask.updatePixels();

  if (!hasBody) return;

  let diagonal = gridSize * 1.414;

  for (let dir of [1, -1]) {
    for (let n = 0; n < bodyField.length; n++) {

      let i = dir === 1 ? n : bodyField.length - 1 - n;
      let x = i % cols;
      let y = floor(i / cols);
      let px = x - dir;
      let py = y - dir;

      if (px >= 0 && px < cols) {
        bodyField[i] = min(
          bodyField[i],
          bodyField[px + y * cols] + gridSize
        );
      }

      if (py >= 0 && py < rows) {
        bodyField[i] = min(
          bodyField[i],
          bodyField[x + py * cols] + gridSize
        );

        if (x > 0) {
          bodyField[i] = min(
            bodyField[i],
            bodyField[x - 1 + py * cols] + diagonal
          );
        }

        if (x < cols - 1) {
          bodyField[i] = min(
            bodyField[i],
            bodyField[x + 1 + py * cols] + diagonal
          );
        }
      }
    }
  }
}

function distanceToBody(x, y) {
  if (!hasBody) return 10000;

  let gx = constrain(x / gridSize - 0.5, 0, cols - 1);
  let gy = constrain(y / gridSize - 0.5, 0, rows - 1);

  let x0 = floor(gx);
  let y0 = floor(gy);
  let x1 = min(x0 + 1, cols - 1);
  let y1 = min(y0 + 1, rows - 1);

  let a = lerp(
    bodyField[x0 + y0 * cols],
    bodyField[x1 + y0 * cols],
    gx - x0
  );

  let b = lerp(
    bodyField[x0 + y1 * cols],
    bodyField[x1 + y1 * cols],
    gx - x0
  );

  return lerp(a, b, gy - y0);
}

// CLOTHING RECOMMENDATION
function recommendClothes() {

  // Estimated perceived temperature
  let feltTemp = weather.temperature
    - weather.windSpeed * 0.12
    + weather.sunlight * 0.004
    + max(0, weather.temperature - 20)
    * weather.humidity / 100 * 0.15;

  // Estimated warmth requirement
  wearNeed = max(0, comfortMin - feltTemp);

  wearItems = [];

  let total = 0;

  if (wearNeed === 0) {
    wearItems.push(clothing[0]);

  } else {

    // Add base layer and sweater
    for (let i = 1; i <= 2; i++) {
      if (total < wearNeed) {
        wearItems.push(clothing[i]);
        total += clothing[i].warmth;
      }
    }

    // Choose jacket or down jacket
    if (total < wearNeed) {
      let item = wearNeed - total <= 12
        ? clothing[3] : clothing[4];

      wearItems.push(item);
    }
  }

  wearCount = 0;
  wearProgress = 0;
  wearStart = millis() - clothingInterval;
  showWear = true;
}

// CLOTHING ANIMATION
function updateWear() {
  if (!showWear) return;

  // Display clothing one by one
  if (
    wearCount < wearItems.length &&
    millis() - wearStart >= clothingInterval
  ) {
    wearCount++;
    wearStart = millis();
  }

  // Calculate current warmth
  let total = 0;

  for (let i = 0; i < wearCount; i++) {
    total += wearItems[i].warmth;
  }

  // Calculate comfort progress
  let target = wearNeed > 0
    ? constrain(total / wearNeed, 0, 1)
    : 0;

  // Smooth color transition
  wearProgress = lerp(wearProgress, target, 0.05);

  // Restore original background completely
  if (target === 0 && wearProgress < 0.001) {
    wearProgress = 0;
  }
}

// DISPLAY CLOTHING
function drawClothes() {
  if (!showWear || wearCount === 0) return;

  push();

  imageMode(CORNER);
  rectMode(CORNER);
  textAlign(LEFT, TOP);

  noStroke();
  fill(255);
  textSize(14);

  text("Recommended Clothing", 20, 84);

  for (let i = 0; i < wearCount; i++) {

    let x = 20;
    let y = 108 + i * 110;

    let item = wearItems[i];
    let img = clothingImages[item.name];

    // Clothing image
    if (useClothingImages && img) {

      let scale = min(
        100 / img.width,
        85 / img.height
      );

      let imgW = img.width * scale;
      let imgH = img.height * scale;

      image(
        img,
        x + (100 - imgW) / 2,
        y + (85 - imgH) / 2,
        imgW,
        imgH
      );

    } else {

      // Image placeholder
      fill(255, 35);
      rect(x, y, 100, 85, 5);
    }

    // Clothing name
    fill(255);
    textSize(12);
    text(item.name, x + 5, y + 90);

    // Delete button position
    let bx = x + 88;
    let by = y + 12;

    // Hover effect
    let hover = dist(mouseX, mouseY, bx, by) < 10;

    fill(20, 30, 50, hover ? 160 : 80);
    circle(bx, by, 20);

    // Draw cross
    stroke(255);
    strokeWeight(1.2);

    line(bx - 3, by - 3, bx + 3, by + 3);
    line(bx + 3, by - 3, bx - 3, by + 3);

    noStroke();
  }

  pop();
}

// REMOVE CLOTHING
function mousePressed() {
  if (!showWear) return;

  for (let i = 0; i < wearCount; i++) {

    let bx = 108;
    let by = 120 + i * 110;

    // Click the delete button
    if (dist(mouseX, mouseY, bx, by) < 10) {

      wearItems.splice(i, 1);
      wearCount--;
      wearStart = millis();

      return;
    }
  }
}

// RESET CLOTHING
function resetWear() {
  showWear = false;
  wearProgress = 0;
  wearCount = 0;
  wearItems = [];
  wearNeed = 0;
}

// WEATHER INFORMATION
function drawInformation() {

  let info = [
    "Temperature: " + nf(weather.temperature, 0, 1) + "°C",
    "Humidity: " + round(weather.humidity) + "%",
    "Wind: " + nf(weather.windSpeed, 0, 1) + " km/h",
    "Wind direction: " + round(weather.windDirection) + "°"
  ];

  select("#weather-info").html(info.join("<br>"));
}

// WEATHER SLIDERS
function addSlider(key, label, minValue, maxValue) {

  let box = createElement("label");
  box.parent("controls");

  createSpan(label).parent(box);

  let slider = createSlider(
    minValue,
    maxValue,
    weather[key],
    1
  );

  slider.parent(box);
  sliders[key] = slider;

  slider.input(() => {

    weather[key] = Number(slider.value());

    resetWear();
    drawInformation();

    select("#status").html("Demo weather");
  });
}

// CURRENT LOCATION
function getLocation() {

  if (!navigator.geolocation) {
    select("#status").html("Geolocation is unavailable");
    return;
  }

  select("#status").html("Getting your location...");

  navigator.geolocation.getCurrentPosition(

    (position) => {

      let lat = position.coords.latitude;
      let lon = position.coords.longitude;

      loadWeather(lat, lon);
    },

    (error) => {

      console.log(
        "Location error:",
        error.code,
        error.message
      );

      if (error.code === 1) {

        select("#status").html(
          "Location permission denied"
        );

      } else if (error.code === 2) {

        select("#status").html(
          "Unable to determine your location"
        );

      } else if (error.code === 3) {

        select("#status").html(
          "Location request timed out"
        );

      } else {

        select("#status").text(error.message);
      }
    },

    {
      enableHighAccuracy: false,
      timeout: 60000,
      maximumAge: 300000
    }
  );
}

// OPEN-METEO API
async function loadWeather(lat, lon) {

  select("#status").html("Loading local weather...");

  let url =
    "https://api.open-meteo.com/v1/forecast" +
    "?latitude=" + lat +
    "&longitude=" + lon +
    "&current=temperature_2m,relative_humidity_2m," +
    "shortwave_radiation,wind_speed_10m,wind_direction_10m" +
    "&timezone=auto";

  try {

    let response = await fetch(url);

    if (!response.ok) {
      throw new Error("Weather request failed");
    }

    let data = await response.json();
    let w = data.current;

    let values = {
      temperature: w.temperature_2m,
      humidity: w.relative_humidity_2m,
      sunlight: w.shortwave_radiation,
      windSpeed: w.wind_speed_10m,
      windDirection: w.wind_direction_10m
    };

    if (!Object.values(values).every(Number.isFinite)) {
      throw new Error("Incomplete weather data");
    }

    weather = values;

    resetWear();
    windLayer.clear();

    // Update sliders
    for (let key in sliders) {
      sliders[key].value(weather[key]);
    }

    // Update weather information
    drawInformation();

    select("#status").html(
      "My Location · " + w.time.replace("T", " ")
    );

  } catch (error) {

    console.error(error);

    select("#status").html(
      "Weather unavailable · Using existing weather values"
    );
  }
}
