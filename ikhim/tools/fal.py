import json, os, time, base64, urllib.request, mimetypes

KEY = open(os.path.expanduser('~/.fal-key')).read().strip()
H = {'Authorization': 'Key ' + KEY, 'Content-Type': 'application/json'}

def req(url, data=None, method=None, headers=H):
    body = json.dumps(data).encode() if isinstance(data, (dict, list)) else data
    r = urllib.request.Request(url, data=body, headers=headers, method=method)
    with urllib.request.urlopen(r, timeout=300) as f:
        return json.loads(f.read() or b'{}')

def data_uri(path):
    mt = mimetypes.guess_type(path)[0] or 'image/jpeg'
    return 'data:%s;base64,%s' % (mt, base64.b64encode(open(path, 'rb').read()).decode())

def upload(path, ctype):
    r = req('https://rest.alpha.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3',
            {'content_type': ctype, 'file_name': os.path.basename(path)})
    u = urllib.request.Request(r['upload_url'], data=open(path, 'rb').read(),
                               headers={'Content-Type': ctype}, method='PUT')
    urllib.request.urlopen(u, timeout=600).read()
    return r['file_url']

def run(endpoint, payload, poll=3):
    t = time.time()
    s = req('https://queue.fal.run/' + endpoint, payload)
    while True:
        st = req(s['status_url'])
        if st.get('status') == 'COMPLETED':
            break
        time.sleep(poll)
    return req(s['response_url']), round(time.time() - t, 1)

def save(url, path):
    urllib.request.urlretrieve(url, path)
