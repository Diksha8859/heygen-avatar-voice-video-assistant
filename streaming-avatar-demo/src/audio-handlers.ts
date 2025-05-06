export class AudioRecorder {
    private mediaRecorder: MediaRecorder | null = null;
    private audioChunks: Blob[] = [];
    private isRecording = false;

    constructor(
        private onStatusChange: (status: string) => void,
        private onTranscriptionComplete: (text: string) => void
    ) {}

    async startRecording() {
        try {
            console.log('Requesting microphone access...');
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            console.log('Microphone access granted');

            this.mediaRecorder = new MediaRecorder(stream);
            this.audioChunks = [];
            this.isRecording = true;

            this.mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    console.log('Received audio chunk:', event.data.size, 'bytes');
                    this.audioChunks.push(event.data);
                }
            };

            this.mediaRecorder.onstop = async () => {
                console.log('Recording stopped, processing audio...');
                const audioBlob = new Blob(this.audioChunks, { type: 'audio/webm' });
                console.log('Audio blob size:', audioBlob.size, 'bytes');
                await this.sendToDeepgram(audioBlob);
            };

            this.mediaRecorder.start(1000);
            console.log('Started recording');
            this.onStatusChange('Recording... Speak now');
        } catch (error) {
            console.error('Error starting recording:', error);
            this.onStatusChange('Error: ' + (error as Error).message);
        }
    }

    stopRecording() {
        if (this.mediaRecorder && this.isRecording) {
            console.log('Stopping recording...');
            this.mediaRecorder.stop();
            this.isRecording = false;
            this.onStatusChange('Processing audio...');

            const stream = this.mediaRecorder.stream;
            stream.getTracks().forEach(track => track.stop());
        }
    }

    private async sendToDeepgram(audioBlob: Blob) {
        try {
            console.log('Sending audio to Deepgram API...');
            const response = await fetch("https://api.deepgram.com/v1/listen", {
                method: "POST",
                headers: {
                    'Authorization': `Token ${import.meta.env.VITE_DEEPGRAM_API_KEY}`,
                    'Content-Type': 'audio/webm'
                },
                body: audioBlob
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`HTTP error! status: ${response.status}, details: ${errorText}`);
            }

            const data = await response.json();
            const transcript = data.results?.channels?.[0]?.alternatives?.[0]?.transcript || '';

            console.log('Received transcription:', transcript);
            this.onStatusChange('');
            this.onTranscriptionComplete(transcript);
        } catch (error) {
            console.error('Error transcribing audio with Deepgram:', error);
            this.onStatusChange('Error: Failed to transcribe audio');
        }
    }
}
