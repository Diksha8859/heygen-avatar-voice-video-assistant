import os
import numpy as np
from sentence_transformers import SentenceTransformer
from pymongo import MongoClient
from pymongo.errors import ConnectionFailure
from openai import AzureOpenAI
from dotenv import load_dotenv
import traceback

load_dotenv()

MONGO_URL = os.getenv("MONGO_URL")
AZURE_OPENAI_API_KEY = os.getenv("AZURE_OPENAI_KEY") or os.getenv("AZURE_OPENAI_API_KEY")
AZURE_OPENAI_ENDPOINT = os.getenv("AZURE_OPENAI_ENDPOINT")
AZURE_DEPLOYMENT_NAME = os.getenv("AZURE_DEPLOYMENT_NAME")

if not all([MONGO_URL, AZURE_OPENAI_API_KEY, AZURE_OPENAI_ENDPOINT, AZURE_DEPLOYMENT_NAME]):
    raise EnvironmentError("Missing required env vars: MONGO_URL, AZURE_OPENAI_API_KEY, AZURE_OPENAI_ENDPOINT, AZURE_DEPLOYMENT_NAME")

print(f"Mongo URL: {MONGO_URL}")
print(f"Azure OpenAI Endpoint: {AZURE_OPENAI_ENDPOINT}")
print(f"Azure Deployment Name: {AZURE_DEPLOYMENT_NAME}")

embedding_model = SentenceTransformer("thenlper/gte-base")

try:
    client = MongoClient(MONGO_URL)
    client.admin.command("ping")
    print("MongoDB connection successful.")
except ConnectionFailure as e:
    print("MongoDB connection failed:", e)
    raise

collection = client["embedding_database"]["embeddings"]

openai_client = AzureOpenAI(
    api_key=AZURE_OPENAI_API_KEY,
    azure_endpoint=AZURE_OPENAI_ENDPOINT,
    api_version="2024-02-15-preview",
)

def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    if np.linalg.norm(a) == 0 or np.linalg.norm(b) == 0:
        return 0.0
    return float(np.dot(a / np.linalg.norm(a), b / np.linalg.norm(b)))

def mongo_vector_search(query: str, top_k: int = 3) -> str:
    try:
        query_vec = embedding_model.encode(query)
        if not isinstance(query_vec, np.ndarray):
            query_vec = np.array(query_vec)
        print(f"Query vector shape: {query_vec.shape}")
    except Exception as e:
        print(f"Error encoding query: {e}")
        traceback.print_exc()
        return f"Error encoding query: {e}"

    results = []
    for doc in collection.find({}, {"text": 1, "embedding": 1}):
        try:
            doc_vec = np.array(doc.get("embedding", []), dtype=np.float32)
            if doc_vec.shape != query_vec.shape:
                print(f"Skipping doc due to shape mismatch: doc {doc.get('text','')} vec shape {doc_vec.shape}")
                continue
            sim = cosine_similarity(query_vec, doc_vec)
            results.append((sim, doc.get("text", "")))
        except Exception as e:
            print(f"Error processing doc: {e}")
            traceback.print_exc()
            continue

    if not results:
        print("No relevant context found in MongoDB.")
        return "No relevant context found in MongoDB."

    top_results = sorted(results, key=lambda x: x[0], reverse=True)[:top_k]
    print(f"Top results (similarity, text): {top_results}")
    return "\n".join([f"{i+1}. {text}" for i, (_, text) in enumerate(top_results)])

def run_rag_pipeline(query: str, system_prompt: str = "") -> str:
    print(f"Running RAG pipeline with query: {query}")
    context = mongo_vector_search(query)
    prompt = f"{system_prompt}\n\nUse the following context to answer the question:\n\n{context}\n\nQuestion: {query}\nAnswer:"
    print(f"Constructed prompt: {prompt}")

    try:
        response = openai_client.chat.completions.create(
            deployment_id=AZURE_DEPLOYMENT_NAME,
            messages=[{"role": "user", "content": prompt}],
            temperature=0.7,
            max_tokens=500,
        )
        answer = response.choices[0].message.content.strip()
        print(f"OpenAI response: {answer}")
        return answer
    except Exception as e:
        print(f"Error from OpenAI: {e}")
        traceback.print_exc()
        return f"Error from OpenAI: {e}"
