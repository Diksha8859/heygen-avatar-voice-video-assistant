import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from openai import AzureOpenAI
from dotenv import load_dotenv

from rag import mongo_vector_search 

load_dotenv()

AZURE_OPENAI_KEY = os.getenv("AZURE_OPENAI_KEY")
AZURE_OPENAI_ENDPOINT = os.getenv("AZURE_OPENAI_ENDPOINT")
AZURE_DEPLOYMENT_NAME = os.getenv("AZURE_DEPLOYMENT_NAME")
AZURE_API_VERSION = "2024-02-15-preview"  

if not all([AZURE_OPENAI_KEY, AZURE_OPENAI_ENDPOINT, AZURE_DEPLOYMENT_NAME]):
    raise EnvironmentError("Missing Azure OpenAI configuration in environment variables")

openai_client = AzureOpenAI(
    api_key=AZURE_OPENAI_KEY,
    azure_endpoint=AZURE_OPENAI_ENDPOINT,
    api_version=AZURE_API_VERSION,
)

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def run_rag_pipeline(query: str, system_prompt: str = "") -> str:
    print(f"Running RAG pipeline for query: {query!r}")

    try:
        context = mongo_vector_search(query)
        print(f"Retrieved context:\n{context}")
    except Exception as e:
        print(f"Error during vector search: {e}")
        return f"Failed to retrieve context: {e}"

    prompt = (
        f"{system_prompt}\n\nUse the following context to answer the question:\n\n"
        f"{context}\n\nQuestion: {query}\nAnswer:"
    )
    print(f"Constructed prompt:\n{prompt}")

    try:
        response = openai_client.chat.completions.create(
            model=AZURE_DEPLOYMENT_NAME,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": prompt}
            ],
            temperature=0.7,
            max_tokens=500,
        )

        answer = response.choices[0].message.content.strip()
        print(f"OpenAI response: {answer}")
        return answer

    except Exception as e:
        print(f"OpenAI API error: {e}")
        return f"Error from OpenAI: {e}"

@app.post("/rag")
async def rag_endpoint(request: Request):
    try:
        body = await request.json()
        query = body.get("query", "").strip()
        system_prompt = body.get("system_prompt", "").strip()

        if not query:
            return JSONResponse(status_code=400, content={"error": "Missing 'query' in request"})

        print(f"Received /rag request: {query!r}")
        answer = run_rag_pipeline(query, system_prompt)
        return {"answer": answer}

    except Exception as e:
        print(f"/rag endpoint error: {e}")
        return JSONResponse(status_code=500, content={"error": str(e)})

@app.get("/ping")
async def ping():
    return JSONResponse(content={"message": "pong"})
