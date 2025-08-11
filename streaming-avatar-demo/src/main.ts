import StreamingAvatar, {
  AvatarQuality,
  StreamingEvents,
  TaskType,
} from "@heygen/streaming-avatar";

import { OpenAIAssistant } from "./openai-assistant";
import { AudioRecorder } from "./audio-handlers";
import { setupChromaKey } from "./chromaKey";

const canvasElement = document.getElementById("avatarCanvas") as HTMLCanvasElement;
const chromaKeyToggle = document.getElementById("chromaKeyToggle") as HTMLInputElement;
const videoElement = document.getElementById("avatarVideo") as HTMLVideoElement;
const startButton = document.getElementById("startSession") as HTMLButtonElement;
const endButton = document.getElementById("endSession") as HTMLButtonElement;
const userInput = document.getElementById("userInput") as HTMLInputElement;
const recordButton = document.getElementById("recordButton") as HTMLButtonElement;
const recordingStatus = document.getElementById("recordingStatus") as HTMLParagraphElement;

let avatar: StreamingAvatar | null = null;
let openaiAssistant: OpenAIAssistant | null = null;
let audioRecorder: AudioRecorder | null = null;
let stopChromaKeyProcessing: (() => void) | null = null;
let sessionData: any = null;
let isRecording = false;

async function fetchAccessToken(): Promise<string> {
  const apiKey = import.meta.env.VITE_HEYGEN_API_KEY;
  const response = await fetch("https://api.heygen.com/v1/streaming.create_token", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });

  const { data } = await response.json();
  return data.token;
}

async function initializeAvatarSession() {
  startButton.disabled = true;

  try {
    const token = await fetchAccessToken();
    avatar = new StreamingAvatar({ token });

    // Use your backend rag endpoint here
    openaiAssistant = new OpenAIAssistant("http://localhost:8000/rag");

    avatar.on(StreamingEvents.STREAM_READY, handleStreamReady);
    avatar.on(StreamingEvents.STREAM_DISCONNECTED, handleStreamDisconnected);

    sessionData = await avatar.createStartAvatar({
      quality: AvatarQuality.High,
      avatarName: "Katya_CasualLook_public",
      disableIdleTimeout: true,
      language: "en",
    });

    console.log("Session data:", sessionData);
    endButton.disabled = false;

  } catch (error) {
    console.error("Failed to initialize avatar session:", error);
    startButton.disabled = false;
  }
}

function handleStreamReady(event: any) {
  if (event.detail && videoElement) {
    videoElement.srcObject = event.detail;
    videoElement.onloadedmetadata = () => {
      videoElement.play().catch(console.error);
      updateChromaKeyState();
    };
  } else {
    console.error("Stream is not available");
  }
}

function handleStreamDisconnected() {
  console.log("Stream disconnected");

  if (videoElement) {
    videoElement.srcObject = null;
  }

  if (stopChromaKeyProcessing) {
    stopChromaKeyProcessing();
    stopChromaKeyProcessing = null;
  }

  startButton.disabled = false;
  endButton.disabled = true;
}

async function terminateAvatarSession() {
  if (!avatar || !sessionData) return;

  await avatar.stopAvatar();
  videoElement.srcObject = null;

  if (stopChromaKeyProcessing) {
    stopChromaKeyProcessing();
    stopChromaKeyProcessing = null;
  }

  avatar = null;
}

function initializeAudioRecorder() {
  audioRecorder = new AudioRecorder(
    (status) => {
      recordingStatus.textContent = status;
    },
    async (transcribedText) => {
      try {
        if (userInput) {
          userInput.value = transcribedText;
        }

        if (openaiAssistant && avatar) {
          const response = await openaiAssistant.getResponse(transcribedText);
          await avatar.speak({
            text: response,
            taskType: TaskType.REPEAT,
          });
        }
      } catch (error) {
        console.error("Error processing transcribed input:", error);
      }
    }
  );
}

async function toggleRecording() {
  if (!audioRecorder) {
    initializeAudioRecorder();
  }

  if (!isRecording) {
    recordButton.textContent = "Stop Recording";
    await audioRecorder?.startRecording();
    isRecording = true;
  } else {
    recordButton.textContent = "Start Recording";
    audioRecorder?.stopRecording();
    isRecording = false;
  }
}

function updateChromaKeyState() {
  if (!videoElement.srcObject) return;

  if (stopChromaKeyProcessing) {
    stopChromaKeyProcessing();
    stopChromaKeyProcessing = null;
  }

  if (chromaKeyToggle.checked) {
    canvasElement.style.display = "block";
    videoElement.style.display = "none";

    stopChromaKeyProcessing = setupChromaKey(videoElement, canvasElement, {
      minHue: 60,
      maxHue: 180,
      minSaturation: 0.1,
      threshold: 1.0,
    });
  } else {
    videoElement.style.display = "block";
    canvasElement.style.display = "none";
  }
}

startButton.addEventListener("click", initializeAvatarSession);
endButton.addEventListener("click", terminateAvatarSession);
recordButton.addEventListener("click", toggleRecording);
chromaKeyToggle.addEventListener("click", updateChromaKeyState);
