import subprocess,sys
import speech_recognition as sr
import os
import webbrowser
#import openai
import datetime
def say(text):
        subprocess.run(["say", text])
    #os.system(f"say '{text}'")

def takeCommand():
    r = sr.Recognizer()
    with sr.Microphone() as source:
        print("Listening...")
        r.pause_threshold = 1
        audio = r.listen(source)

    try:
        print("Recognizing...")
        query = r.recognize_google(audio, language="en-in")
        print(f"User said: {query}\n")
    except sr.UnknownValueError:
        return "Sorry, I could not understand your voice. Please try again."
        query = ""
    # except sr.RequestError:
    #     print("Network error. Please check your internet connection.")
    #     query = ""
    except Exeception as e :
        return "Some error occurred .Sorry from Pixi"
    return query

if __name__ == '__main__':
    print('PyCharm')
    say("Hello , I am Pixi A.I. ")
    while True:
        query = takeCommand()
        say(query)
        # todo: Add more sites
        sites=[["youtube","https://www.youtube.com/"],["pinterest","https://in.pinterest.com/homefeed/"],["wikipedia","https://www.wikipedia.org"]]
        for site in sites:
            if f"Open {site[0]}".lower() in query.lower():
                say(f"Opening {site[0]} ...")
                webbrowser.open(site[1])
        # TODO :

        if "Open music".lower() in query.lower() :
            musicPath="/Users/janhvi/Downloads/FijiBlue-Waves.mp3"
            #os.startfile(musicPath) not supported in mac
            # option 1 :opener ="open" if sys.platform == "darwin" else "xdg-open"
            # subprocess.call([opener,musicPath])
            os.system(f"open {musicPath}")
        if "the time" in query:
            strfTime =datetime.datetime.now().strftime("%H:%M:%S")
            say(f"The time is {strfTime}")
        if "the date" in query:
            strfDate = datetime.datetime.now().strftime("%d %B %Y")
            say(f"Today's date is {strfDate}")

        if "Open Face".lower() in query.lower():
            os.system(f"open /System/Applications/FaceTime.app ")

        if "Open Visual Studio Code".lower() in query.lower():
            #os.system(f"open /System/Applications/Notes.app ")
            subprocess.Popen(["open", "/Users/janhvi/Downloads/Visual Studio Code.app"])
        #we can code similarly for multiple apps like done in sites ,by creating a list and loop
