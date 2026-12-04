from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.common.keys import Keys
import logging
from secrets_config import secrets
from pathlib import Path

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')

currentFile = Path(__file__)
imagesPath = currentFile.parent / "images/"

imagesPath.mkdir(parents=True, exist_ok=True)

options = Options()
options.add_argument('--headless=new')
options.add_argument("--no-sandbox")   
options.add_argument("--disable-dev-shm-usage")
driver = webdriver.Chrome(options=options)
driver.execute_cdp_cmd(
    "Emulation.setTimezoneOverride", {"timezoneId": "Europe/Oslo"}
)
def get_text(element):
    try:
        return element.get_attribute("textContent")
    except:
        logging.info("No text found!")
        try:
                return element.text
        except:
            try:
                return element.get_attribute("innerHTML")
            except:
                logging.error("Error! Didn't found task's text.")
                return None
            

def multiplication_work(multiplication_driver):
    logging.info('Start working')
    while True:
        try:
            WebDriverWait(multiplication_driver, 0.1).until(EC.presence_of_element_located(By.XPATH, '/html/body/div/div/div/div/main/div/div/div[4]/div/div[2]/div/div[2]/div[2]/div/button[2]/span'))
            multiplication_driver.save_screenshot('images/finish.png')
        except:
            pass 
        try:
            oppgave = WebDriverWait(multiplication_driver, 1.5).until(EC.visibility_of_element_located((By.XPATH, '/html/body/div/div/div/div/main/div/div/div[3]/div/div[1]/div[1]/div/div/h1')))
        except:
            multiplication_driver.save_screenshot('images/no_task.png')
            logging.info("Finished")
            logging.info(f'Trying to find task...')
            for tryNum in range(5):
                try:
                    multiplication_driver.find_element(By.XPATH, '/html/body/div/div/div/div/main/div/div/div[4]/div/div[2]/div/div[2]/div[2]/div/button[2]/span')
                except:
                    pass
                try:
                    multiplication_driver.find_element(By.XPATH, '/html/body/div/div/div/div/main/div/div/div[4]/div/div/div/div[2]/div[2]/div/button').click()
                except:
                    pass
                try:
                    multiplication_driver.find_element(By.XPATH, '//span[text()="Kjemp"]/..').click() #"Kjemp" button
                except:
                    pass
                try:
                    multiplication_driver.find_element(By.XPATH, '/html/body/div/div/div/div/main/div/div/div[3]/div/div/div[2]/div/div/div[2]/button').click()
                    multiplication_driver.refresh()
                    continue
                except:
                    pass
            if tryNum == 4:
                logging.info('No task found')
                try:
                    oppgave = WebDriverWait(multiplication_driver, 1.5).until(EC.presence_of_element_located((By.XPATH, '/html/body/div/div/div/div/main/div/div/div[3]/div/div[1]/div[1]/div/div/h1')))
                except:
                    multiplication_driver.get('https://skolenmin.cdu.no/komponent/vulkanen-multiplikasjon-6909ff5153a6b3831f440854?_=juleduell-6acce283ffd4932a7ed17212') #link to the multiplication task
                    multiplication_driver.execute_script("""// 1. Обнуляем длительность всех CSS-переходов и анимаций (сработает и для будущих кликов)
const style = document.createElement('style');
style.innerHTML = `
  *, *::before, *::after {
    transition-duration: 0.001s !important;
    transition-delay: 0s !important;
    animation-duration: 0.001s !important;
    animation-delay: 0s !important;
  }
`;
document.head.appendChild(style);

// 2. Ускоряем все таймеры setTimeout (часто кнопки ждут окончания анимации по таймеру)
const origSetTimeout = window.setTimeout;
window.setTimeout = function(fn, delay, ...args) {
  return origSetTimeout(fn, delay ? delay / 50 : 0, ...args);
};

// 3. Перехватываем новые нативные JS-анимации, создаваемые при клике (Web Animations API)
const origAnimate = Element.prototype.animate;
Element.prototype.animate = function(...args) {
  const anim = origAnimate.apply(this, args);
  try { anim.finish(); } catch { anim.playbackRate = 1000; }
  return anim;
};
""")
            continue
        oppgave = get_text(oppgave)
        if oppgave is None or len(oppgave.split()) != 5:
            logging.info('No task found?')
            continue
        logging.info('Found task')
        oppgave = oppgave.split()
        assert len(oppgave) == 5, f'Length is not 5, length is {len(oppgave)}'
        if oppgave[2] == '?':
            answer = int(oppgave[-1]) // int(oppgave[0])
        elif oppgave[0] == '?':
            answer = int(oppgave[-1]) // int(oppgave[2])
        elif oppgave[-1] == '?':
            answer = int(oppgave[0]) * int(oppgave[2])
        else:
            raise ValueError('No answer')
        logging.info(f'Task: {oppgave}')
        try:
            WebDriverWait(multiplication_driver, 2).until(EC.visibility_of_element_located((By.XPATH, '/html/body/div/div/div/div/main/div/div/div[3]/div/div[1]/div[2]/ul')))
        except: 
            continue
        logging.info(f'Answer: {answer}')
        try:
            button = WebDriverWait(multiplication_driver, 1.5).until(EC.element_to_be_clickable((By.XPATH, f'//button[text()="{answer}"]')))
        except:
            logging.info("Didn't found anwser")
            continue
        button_text = get_text(button)
        if button_text is None:
            continue
        logging.info(f'Variant: {button_text}')
        try:
            if str(button_text) == str(answer):
                logging.info(f'Variant: ({button_text}) is right')
                button.click()
                continue
        except:
            pass
try:
    try:
        logging.info('start')
        driver.get("https://skolenmin.cdu.no")
        enter_box = WebDriverWait(driver, 6).until(EC.visibility_of_element_located((By.ID, 'org_selector_filter')))
        enter_box.send_keys('Eigersund municipality')
        driver.save_screenshot("images/viewport.png")
        enter_box.send_keys(*[Keys.ENTER for i in range(4)])
        username = WebDriverWait(driver, 5).until(EC.visibility_of_element_located((By.XPATH, '/html/body/div/article/section[2]/div[1]/form[1]/div[1]/input')))
        username.send_keys(secrets.username)
        logging.info('Logging inn')
        password = WebDriverWait(driver, 5).until(EC.visibility_of_element_located((By.XPATH, '/html/body/div/article/section[2]/div[1]/form[1]/div[2]/input')))    # Wait briefly to view the results
        password.send_keys(secrets.password)
        submit = WebDriverWait(driver, 5).until(EC.element_to_be_clickable((By.XPATH, '/html/body/div/article/section[2]/div[1]/form[1]/button')))
        submit.click()
        try:
            WebDriverWait(driver, 2.5).until(EC.element_to_be_clickable((By.XPATH, '/html/body/div/article/section[2]/ul/li/a'))).click()
        except: 
            pass
        driver.get('https://skolenmin.cdu.no/komponent/vulkanen-multiplikasjon-6909ff5153a6b3831f440854?_=juleduell-6acce283ffd4932a7ed17212')
        driver.execute_script("""// 1. Обнуляем длительность всех CSS-переходов и анимаций (сработает и для будущих кликов)
const style = document.createElement('style');
style.innerHTML = `
  *, *::before, *::after {
    transition-duration: 0.001s !important;
    transition-delay: 0s !important;
    animation-duration: 0.001s !important;
    animation-delay: 0s !important;
  }
`;
document.head.appendChild(style);

// 2. Ускоряем все таймеры setTimeout (часто кнопки ждут окончания анимации по таймеру)
const origSetTimeout = window.setTimeout;
window.setTimeout = function(fn, delay, ...args) {
  return origSetTimeout(fn, delay ? delay / 50 : 0, ...args);
};

// 3. Перехватываем новые нативные JS-анимации, создаваемые при клике (Web Animations API)
const origAnimate = Element.prototype.animate;
Element.prototype.animate = function(...args) {
  const anim = origAnimate.apply(this, args);
  try { anim.finish(); } catch { anim.playbackRate = 1000; }
  return anim;
};
""")
    except:
        logging.error('Wrong password, username or something else! See images/error.png')
        raise ValueError('Wrong password, username or somethin else!')
    logging.info('Login successfull. Starting to work.')
    multiplication_work(driver)
except Exception as exception:
    driver.save_screenshot('images/error.png')
    raise exception
finally:
    driver.quit()