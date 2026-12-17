import hashlib, hmac, json, secrets, sqlite3, time, re, webbrowser, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from contextlib import closing

ROOT = Path(__file__).resolve().parent
DB = ROOT / 'quickbite.sqlite3'
MENU = {
    'pizza': ('Garden Pizza', {'Regular': 149, 'Medium': 229, 'Large': 329}),
    'noodles': ('Street-Style Noodles', {'Half': 79, 'Full': 139}),
    'burger': ('Classic Burger', {'Half': 89, 'Full': 159}),
    'rice': ('Signature Rice Bowl', {'Half': 69, 'Full': 129})
}

def digest(password, salt):
    return hashlib.pbkdf2_hmac('sha256', password.encode(), salt, 300000)

def initialize():
    with closing(sqlite3.connect(DB)) as db, db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users(role TEXT PRIMARY KEY, uid TEXT UNIQUE, salt BLOB, hash BLOB);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, role TEXT, expires INTEGER);
        CREATE TABLE IF NOT EXISTS store(id INTEGER PRIMARY KEY, opened INTEGER);
        INSERT OR IGNORE INTO store VALUES(1,1);
        CREATE TABLE IF NOT EXISTS items(id TEXT PRIMARY KEY, stock INTEGER CHECK(stock>=0));
        CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY, created INTEGER, name TEXT,
            phone TEXT, address TEXT, lines TEXT, total INTEGER, status TEXT);
        """)
        for role in ('admin','user'):
            salt = secrets.token_bytes(16)
            db.execute('INSERT OR IGNORE INTO users VALUES(?,?,?,?)',
                       (role, role+'123', salt, digest(role+'123', salt)))
        db.executemany('INSERT OR IGNORE INTO items VALUES(?,20)', [(k,) for k in MENU])

def check(ok, message='Invalid request'):
    if not ok:
        raise ValueError(message)

def field(data, key, minimum=1, maximum=100):
    s = data.get(key)
    check(isinstance(s,str) and minimum <= len(s.strip()) <= maximum, 'Check your '+key)
    return s.strip()

def api(db, action, data, token):
    now = int(time.time())
    db.execute('BEGIN IMMEDIATE' if action != 'state' else 'BEGIN')
    if action == 'login':
        role = field(data,'role')
        row = db.execute('SELECT salt,hash FROM users WHERE role=? AND uid=?',
                         (role, field(data,'uid'))).fetchone()
        check(row and hmac.compare_digest(row[1], digest(field(data,'password'),row[0])),
              'Wrong ID or password for this login.')
        key = secrets.token_urlsafe(32)
        db.execute('DELETE FROM sessions WHERE expires<=? OR token=?',(now,token))
        db.execute('INSERT INTO sessions VALUES(?,?,?)',(key,role,now+28800))
        return {'token':key}
    session = db.execute('SELECT role FROM sessions WHERE token=? AND expires>?',(token,now)).fetchone()
    if not session:
        raise PermissionError()
    role = session[0]
    opened = bool(db.execute('SELECT opened FROM store WHERE id=1').fetchone()[0])
    stock = dict(db.execute('SELECT id,stock FROM items'))
    if action == 'logout':
        db.execute('DELETE FROM sessions WHERE token=?',(token,))
    elif action == 'state':
        orders = []
        for row in db.execute('SELECT * FROM orders ORDER BY id DESC'):
            order = dict(row)
            order['lines'] = json.loads(order['lines'])
            orders.append(order)
        return dict(role=role, opened=opened, stock=stock, menu=MENU, orders=orders)
    elif action == 'order' and role == 'user':
        check(opened, 'Store is closed')
        check(data.get('payment')=='COD','Only cash on delivery is available.')
        name, phone, address = field(data,'name',2,60), field(data,'phone'), field(data,'address',10,300)
        check(re.fullmatch('[6-9][0-9]{9}',phone),'Enter a valid Indian mobile number.')
        check(sum(c.isalpha() for c in address)>=4 and len(address.split())>=2,
              'Enter your house, street and locality.')
        lines = data.get('lines')
        check(isinstance(lines,list) and 1<=len(lines)<=9, 'Check your cart.')
        total, saved = 0, []
        for line in lines:
            check(isinstance(line,dict))
            item, size, qty = (line.get(k) for k in ('item','size','qty'))
            check(isinstance(item,str) and item in MENU and isinstance(size,str) and size in MENU[item][1])
            check(type(qty)==int and 1<=qty<=9999)
            changed = db.execute('UPDATE items SET stock=stock-? WHERE id=? AND stock>=?',(qty,item,qty))
            check(changed.rowcount, 'Insufficient stock for '+MENU[item][0])
            price = MENU[item][1][size]
            total += qty*price
            saved.append(dict(item=item,size=size,qty=qty,price=price))
        db.execute('INSERT INTO orders(created,name,phone,address,lines,total,status) VALUES(?,?,?,?,?,?,?)',
                   (now,name,phone,address,json.dumps(saved),total,'Pending'))
    elif role == 'admin' and action == 'store':
        check(type(data.get('opened'))==bool)
        db.execute('UPDATE store SET opened=? WHERE id=1',(data['opened'],))
    elif role == 'admin' and action == 'stock':
        count = data.get('count')
        check(type(count)==int and 0<=count<=9999 and data.get('item') in MENU)
        changed = db.execute('UPDATE items SET stock=? WHERE id=? AND stock=?',(count,data['item'],data.get('previous')))
        check(changed.rowcount, 'Stock changed. Check the latest count and retry.')
    elif role == 'admin' and action == 'decision':
        status = data.get('status')
        check(status in ('Accepted','Declined') and type(data.get('id'))==int)
        row = db.execute("SELECT lines FROM orders WHERE id=? AND status='Pending'",(data['id'],)).fetchone()
        check(row, 'This order has already been reviewed.')
        if status == 'Declined':
            for line in json.loads(row[0]):
                db.execute('UPDATE items SET stock=stock+? WHERE id=?',(line['qty'],line['item']))
        db.execute('UPDATE orders SET status=? WHERE id=?',(status,data['id']))
    else:
        raise PermissionError()
    return {'ok':True}

class Handler(BaseHTTPRequestHandler):
    def reply(self, code, obj, kind='application/json'):
        body = obj if isinstance(obj,bytes) else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type',kind+'; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Length',str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split('?')[0].lstrip('/') or 'index.html'
        types = {'index.html':'text/html','script.js':'text/javascript','style.css':'text/css','food.js':'text/javascript'}
        if path in types:
            self.reply(200,(ROOT/path).read_bytes(),types[path])
        else:
            self.reply(404,{})

    def do_POST(self):
        try:
            check(self.headers.get_content_type()=='application/json')
            length = int(self.headers.get('Content-Length',0))
            check(0<length<=16384)
            data = json.loads(self.rfile.read(length))
            check(isinstance(data,dict))
            with closing(sqlite3.connect(DB)) as db, db:
                db.row_factory = sqlite3.Row
                result = api(db,self.path.removeprefix('/api/'),data,self.headers.get('Authorization',''))
            self.reply(200,result)
        except PermissionError:
            self.reply(403,{'error':'Please sign in again.'})
        except (ValueError,TypeError,OverflowError) as e:
            self.reply(400,{'error':str(e)})
        except sqlite3.Error:
            self.reply(503,{'error':'Database unavailable. Try again.'})

if __name__ == '__main__':
    initialize()
    server = ThreadingHTTPServer(('127.0.0.1',8765),Handler)
    url = 'http://127.0.0.1:8765/'
    print('QuickBite at',url,'- keep this window open. Press Ctrl+C to stop.')
    if '--test' not in sys.argv:
        webbrowser.open(url)
    server.serve_forever()
