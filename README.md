Hello. To start this programm, follow these steps:

Choose "Trust this folder".

![Help](tutorials/trustfolder.gif)

Write your skolenmin username and password in .env file.

![Help](tutorials/enterpasswordandusername.gif)

Copy and paste commands under to your terminal:

---------------

cd ..

sudo apt update

wget https://dl.google.com/linux/direct/google-chrome-stable_current_amd64.deb

sudo apt install -y ./google-chrome-stable_current_amd64.deb

cd auto_skolenmin_duell

pip install --upgrade pip

python -m venv .venv

source .venv/bin/activate

pip install -r requirements.txt

python main.py

------------------

![Help](tutorials/enter_commandss.gif)

Start programm with:


**python main.py**


If you want to open this project again, you need to wait 1 minute after opening your codespace and after that, you can start the program with just a single command in the terminal:


**source .venv/bin/activate**\
**python main.py**

![Help](tutorials/restart.gif)


To stop programm, enter this command in your terminal:

**CTRL+C**

To start programm, enter this command in your terminal:

**python main.py**

![Help](tutorials/start_and_stop.gif)

If you have any questions, write to me on monolitukraineua@gmail.com

P.S. It is normal to get "error" when you press CTRL+C, don't worry.
