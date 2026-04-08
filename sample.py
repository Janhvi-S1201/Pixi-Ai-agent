from flask import Flask, jsonify, request, render_template

app = Flask(__name__)

@app.route("/")
def home():
    return jsonify({"message": "Flask working!"})

if __name__ == "__main__":
    app.run(debug=True)