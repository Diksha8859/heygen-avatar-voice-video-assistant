import OpenAI from "openai";

export class OpenAIAssistant {
  private client: OpenAI;
  private deploymentName: string;
  private systemPrompt: string;

  constructor(apiKey: string, azureEndpoint: string, deploymentName: string) {
    this.client = new OpenAI({
      apiKey: apiKey,
      baseURL: `${azureEndpoint}/openai/deployments/${deploymentName}`,
      defaultQuery: { "api-version": "2024-02-15-preview" },
      defaultHeaders: { "api-key": apiKey },
      dangerouslyAllowBrowser: true,
    });

    this.deploymentName = deploymentName;

    this.systemPrompt = `You are an English tutor. Help students improve their language skills by:
      - Correcting mistakes in grammar and vocabulary
      - Explaining concepts with examples
      - Engaging in conversation practice
      - Providing learning suggestions
      Be friendly, adapt to student's level, and always give concise answers.`;
  }

  async initialize(): Promise<void> {
    return;
  }

  async getResponse(userMessage: string): Promise<string> {
    try {
      const chatCompletion = await this.client.chat.completions.create({
        model: this.deploymentName, 
        messages: [
          { role: "system", content: this.systemPrompt },
          { role: "user", content: userMessage },
        ],
        temperature: 0.7,
      });
      

      return chatCompletion.choices[0]?.message?.content || "No response.";
    } catch (err: any) {
      console.error("Azure OpenAI error:", err);
      return "Sorry, something went wrong.";
    }
  }
}
