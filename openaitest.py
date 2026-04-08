# import openai
# from config import apikey
#
# openai.api_key = apikey
#
# response = openai.ChatCompletion.create(
#     model="gpt-3.5-turbo",
#     messages=[
#         {"role": "system", "content": "You are a helpful assistant."},
#         {"role": "user", "content": "What is your name?"}
#     ],
#     temperature=0.7,
#     max_tokens=256,
#     top_p=1,
#     frequency_penalty=0,
#     presence_penalty=0,
# )
#
# # Print just the text reply
# print(response['choices'][0]['message']['content'])
from openai import OpenAI
from config import apikey
client = OpenAI(api_key=apikey)

response = client.chat.completions.create(
    model="gpt-3.5-turbo",
    messages=[{"role": "user", "content": "What is your name?"}]
)

print(response.choices[0].message.content)
