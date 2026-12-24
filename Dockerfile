FROM nginx:alpine
COPY dist /usr/share/nginx/html
# no-cache = browsers revalidate each visit (cheap 304s), so updates show at once
RUN chmod -R a+rX /usr/share/nginx/html && sed -i 's/#gzip/gzip/' /etc/nginx/nginx.conf \
 && echo 'add_header Cache-Control "no-cache";' > /etc/nginx/conf.d/cache.conf && nginx -t
