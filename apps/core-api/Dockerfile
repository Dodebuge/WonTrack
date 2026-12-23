FROM eclipse-temurin:25-jdk AS build
WORKDIR /src
COPY gradlew settings.gradle.kts build.gradle.kts gradle.properties ./
COPY gradle gradle
# 의존성은 소스보다 드물게 바뀌므로 따로 받아 캐시에 남깁니다.
RUN ./gradlew --no-daemon -q dependencies --configuration runtimeClasspath > /dev/null
COPY src src
RUN ./gradlew --no-daemon bootJar \
	&& java -Djarmode=tools -jar build/libs/*-SNAPSHOT.jar extract --layers --destination /layers --application-filename app.jar

FROM eclipse-temurin:25-jre-alpine
RUN adduser -D -H app
WORKDIR /app
COPY --from=build /layers/dependencies/ ./
COPY --from=build /layers/spring-boot-loader/ ./
COPY --from=build /layers/snapshot-dependencies/ ./
COPY --from=build /layers/application/ ./
USER app
EXPOSE 8080
ENV JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=60"
HEALTHCHECK --interval=10s --timeout=3s --start-period=60s --start-interval=1s \
	CMD wget -qO /dev/null http://127.0.0.1:8080/health || exit 1
ENTRYPOINT ["java", "-jar", "app.jar"]
