package com.jc2001.campustrade.config;

import java.nio.file.Paths;
import java.nio.file.Files;
import java.io.IOException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
public class UploadResourceConfig implements WebMvcConfigurer {
    @Value("${app.storage.local-dir:./data/uploads}") private String uploadDir;
    @Override public void addResourceHandlers(ResourceHandlerRegistry registry) {
        java.nio.file.Path directory = Paths.get(uploadDir).toAbsolutePath().normalize();
        try { Files.createDirectories(directory); }
        catch (IOException ex) { throw new IllegalStateException("Could not create upload directory: " + directory, ex); }
        String location=directory.toUri().toString();
        if (!location.endsWith("/")) location += "/";
        registry.addResourceHandler("/static/uploads/**").addResourceLocations(location);
    }
}
