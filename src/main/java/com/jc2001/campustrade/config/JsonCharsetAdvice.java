package com.jc2001.campustrade.config;

import java.nio.charset.StandardCharsets;
import org.springframework.core.MethodParameter;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

/** Ensures JSON responses advertise UTF-8 explicitly for older HTTP clients. */
@ControllerAdvice
public class JsonCharsetAdvice implements ResponseBodyAdvice<Object> {
    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType) {
        return true;
    }

    @Override
    public Object beforeBodyWrite(Object body, MethodParameter returnType, MediaType contentType,
            Class<? extends HttpMessageConverter<?>> converterType, ServerHttpRequest request,
            ServerHttpResponse response) {
        if (contentType != null && MediaType.APPLICATION_JSON.isCompatibleWith(contentType)
                && contentType.getCharset() == null) {
            response.getHeaders().set("Content-Type", contentType.toString() + ";charset=" + StandardCharsets.UTF_8.name());
        }
        return body;
    }
}
