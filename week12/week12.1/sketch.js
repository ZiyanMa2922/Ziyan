
let classifier;
let video;

let predictions = [];
let fruit = "";
let modelStatus = "Loading model...";

let persimmonImg;
let bananaImg;

let modelURL = new URL("../assets/fruit-model/", window.location.href).href;

let gap = 95;
let fruitThreshold = 0.75;


function preload() {

  // Load fruit images
  persimmonImg = loadImage("../assets/persimmon.png");
  bananaImg = loadImage("../assets/banana.png");

}


function setup() {

  createCanvas(windowWidth, windowHeight);

  imageMode(CENTER);
  textFont("Arial");

  // Webcam
  video = createCapture(VIDEO, startClassification);
  video.size(640, 480);
  video.hide();

}


// Load the model
async function startClassification() {

  try {

    await ml5.setBackend("webgl");

    classifier = ml5.imageClassifier(modelURL + "model.json");

    await classifier.ready;

    // Load class labels
    let response = await fetch(
      modelURL + "metadata.json",
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error("Could not load model labels");
    }

    let metadata = await response.json();

    // Make sure the labels match the model
    classifier.mapStringToIndex = metadata.labels;

    console.log(metadata.labels);

    classifier.classifyStart(video, gotResult);

  } catch (error) {

    modelStatus = "Could not load model";
    console.log(error);

  }

}


function draw() {

  background(0);

  // Mirrored webcam
  push();

  translate(width, 0);
  scale(-1, 1);

  let ratio = max(
    width / video.width,
    height / video.height
  );

  image(
    video,
    width / 2,
    height / 2,
    video.width * ratio,
    video.height * ratio
  );

  pop();


  let t = millis() / 1000;


  // Fruit pattern
  if (fruit === "persimmon" || fruit === "banana") {

    for (let y = -gap; y < height + gap; y += gap) {

      for (let x = -gap; x < width + gap; x += gap) {

        let col = x / gap;
        let row = y / gap;

        // Staggered arrangement
        let offset = 0;

        if (row % 2 !== 0) {
          offset = gap / 2;
        }

        // Phase offset
        let phase = col * 0.6 + row * 0.8;

        // Size animation
        let s = map(
          sin(t * 2.3 + phase),
          -1, 1,
          35, 90
        );

        // Noise movement
        let nx = map(
          noise(col * 0.3, row * 0.3, t * 0.4),
          0, 1, -11, 11
        );

        let ny = map(
          noise(col * 0.3 + 100, row * 0.3, t * 0.4),
          0, 1, -11, 11
        );

        // Slight rotation
        let angle = sin(t * 1.2 + phase) * 0.35;

        push();

        translate(x + offset + nx, y + ny);
        rotate(angle);

        if (fruit === "persimmon") {

          image(persimmonImg, 0, 0, s, s);

        } else if (fruit === "banana") {

          image(bananaImg, 0, 0, s, s);

        }

        pop();

      }
    }
  }


  // Classification information
  noStroke();
  fill(255);
  textSize(16);
  textAlign(RIGHT, BOTTOM);

  if (predictions.length === 0) {

    text(modelStatus, width - 20, height - 20);

  } else {

    for (let i = 0; i < predictions.length; i++) {

      let name = predictions[i].label;
      let confidence = predictions[i].confidence;
      let score = nf(confidence * 100, 0, 1);

      text(
        name + "  " + score + "%",
        width - 20,
        height - 20 - i * 22
      );

    }
  }

}


// Classification results
function gotResult(results) {

  if (results.length === 0) {
    return;
  }

  predictions = results;

  let label = results[0].label.toLowerCase().trim();
  let confidence = results[0].confidence;

  if (confidence > fruitThreshold) {

    if (label === "persimmon") {

      fruit = "persimmon";

    } else if (label === "banana") {

      fruit = "banana";

    } else {

      fruit = "";

    }

  } else {

    fruit = "";

  }

}


function windowResized() {

  resizeCanvas(windowWidth, windowHeight);

}
