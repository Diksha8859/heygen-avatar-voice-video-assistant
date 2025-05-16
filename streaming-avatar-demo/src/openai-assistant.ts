export class OpenAIAssistant {
  private ragEndpoint: string;
  private systemPrompt: string;

  constructor(ragEndpoint: string) {
    this.ragEndpoint = ragEndpoint;
    this.systemPrompt = `You are an English tutor. Help students improve their spoken and written English using clear, friendly responses. Always correct mistakes gently and give brief explanations if needed.`;
    console.log(`OpenAIAssistant initialized with endpoint: ${this.ragEndpoint}`);
  }

  async getResponse(userMessage: string): Promise<string> {
    console.log(`Sending query to RAG backend: "${userMessage}"`);
    try {
      const response = await fetch(this.ragEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: userMessage,
          system_prompt: this.systemPrompt,
        }),
      });

      console.log(`Received response status: ${response.status}`);

      if (!response.ok) {
        const errorText = await response.text();
        console.error("RAG backend returned error:", response.status, errorText);
        return `Error: Could not get a response from RAG backend. Status ${response.status}`;
      }

      const data: { answer?: string } = await response.json();
      console.log("RAG backend answered:", data.answer);
      return data.answer ?? "No response from RAG backend.";
    } catch (err) {
      console.error("RAG backend error:", err);
      return "Backend error.";
    }
  }
}
