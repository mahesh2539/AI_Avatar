import os
from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from openai import AzureOpenAI

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

client = AzureOpenAI(
    api_key=os.getenv("AZURE_OPENAI_KEY"),
    api_version=os.getenv("API_VERSION"),
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT")
)

DEPLOYMENT_NAME = os.getenv("DEPLOYMENT_NAME")

conversation_memory = []

SYSTEM_PROMPT = """
You are AURA Enterprise Avatar.

You are:
- Professional
- Intelligent
- Helpful
- Enterprise focused
- Expert in Microsoft 365, Azure and AI

Keep responses conversational.
"""

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):

    await websocket.accept()

    while True:

        try:

            data = await websocket.receive_text()

            conversation_memory.append({
                "role": "user",
                "content": data
            })

            messages = [
                {
                    "role": "system",
                    "content": SYSTEM_PROMPT
                }
            ] + conversation_memory[-10:]

            response = client.chat.completions.create(
                model=DEPLOYMENT_NAME,
                messages=messages,
                temperature=0.7,
                max_tokens=500,
                stream=True
            )

            ai_response = response.choices[0].message.content

            conversation_memory.append({
                "role": "assistant",
                "content": ai_response
            })

            await websocket.send_text(ai_response)

        except Exception as e:
            await websocket.send_text(f"Error: {str(e)}")
            break

@app.get("/")
def home():
    return {
        "status": "running",
        "service": "AURA Enterprise Avatar"
    }

if __name__ == "__main__":

    import uvicorn

    uvicorn.run(
        app,
        host="0.0.0.0",
        port=8000
    )